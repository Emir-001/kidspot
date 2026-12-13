import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { createOrm, type OrmCall, type OrmHandler } from '../../../test/orm-mock';
import type { UsersService } from '../users/users.service';
import { UpdateVenueDto } from './dto/update-venue.dto';
import { VenuesService } from './venues.service';

const VENUE_UUID = '3f2b8c1e-9d4a-4b6e-8f2a-1c2d3e4f5a6b';
const OWNER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const OTHER_ID = '1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d';

function setup(handler: OrmHandler = () => undefined) {
  const orm = createOrm(handler);
  const users = {} as unknown as UsersService;
  return { service: new VenuesService(orm.dataSource, users), orm };
}

/** A body as the service receives it; `null` is allowed because `@IsOptional()` lets it through. */
function dto(partial: Record<string, unknown> & { version: number }): UpdateVenueDto {
  return Object.assign(new UpdateVenueDto(), partial);
}

async function captureRejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

/**
 * Handler for an owner (or admin) editing VENUE_UUID: the owner lookup, the
 * viewer's role, the conditional UPDATE result and the post-update detail row.
 */
function editorHandler(opts: { ownerUserId?: string; role?: string; affected?: number; version?: number } = {}): OrmHandler {
  return (q: OrmCall) => {
    if (q.op === 'findOne' && q.entity === 'Venue') return { ownerUserId: opts.ownerUserId ?? OWNER_ID };
    if (q.op === 'findOne' && q.entity === 'User') return { role: opts.role ?? 'parent' };
    if (q.op === 'execute' && q.kind === 'update') return { raw: [], affected: opts.affected ?? 1 };
    if (q.op === 'getRawOne' && q.entity === 'Venue') {
      return { id: VENUE_UUID, slug: 'kids-club-kadikoy', name: 'Kids Club', version: opts.version ?? 3 };
    }
    return undefined;
  };
}

const owner = { id: OWNER_ID };

describe('VenuesService.update optimistic locking', () => {
  it('güncelleme sorgusu version alanını bir artırır ve WHERE ile id + loaded version eşleşmesini ister', async () => {
    const { service, orm } = setup(editorHandler());

    await service.update(owner, VENUE_UUID, dto({ version: 2, name: 'Yeni Ad' }));

    const update = orm.find('execute', 'Venue');
    expect(update?.kind).toBe('update');
    expect(update?.text).toContain('id = :id AND version = :version');
    expect(update?.params).toEqual({ id: VENUE_UUID, version: 2 });
    const values = update?.values as Record<string, unknown>;
    expect(values).toMatchObject({ name: 'Yeni Ad' });
    expect(typeof values.version).toBe('function');
    expect((values.version as () => string)()).toBe('version + 1');
  });

  it('alan gönderilmezse bile koşullu güncelleme çalışır (yalnızca version artışı)', async () => {
    const { service, orm } = setup(editorHandler());

    await service.update(owner, VENUE_UUID, dto({ version: 4 }));

    const update = orm.find('execute', 'Venue');
    expect(update).toBeDefined();
    expect(Object.keys(update?.values as object)).toEqual(['version']);
    expect(update?.params).toMatchObject({ version: 4 });
  });

  it('gönderilmeyen alanları SET listesine koymaz, açıkça null gönderilen alanı temizler', async () => {
    const { service, orm } = setup(editorHandler());

    await service.update(owner, VENUE_UUID, dto({ version: 1, phone: null, city: 'Ankara' }));

    const values = orm.find('execute', 'Venue')?.values as Record<string, unknown>;
    expect(Object.keys(values).sort()).toEqual(['city', 'phone', 'version']);
    expect(values.phone).toBeNull();
    expect(values.city).toBe('Ankara');
  });

  it('başarılı güncelleme sonrası detayı version ile birlikte döndürür', async () => {
    const { service } = setup(editorHandler({ version: 3 }));

    const venue = await service.update(owner, VENUE_UUID, dto({ version: 2, name: 'Yeni Ad' }));

    expect(venue).toMatchObject({ id: VENUE_UUID, version: 3 });
  });

  it('eşleşen satır yoksa (affected 0) 409 version_conflict fırlatır', async () => {
    const { service, orm } = setup(editorHandler({ affected: 0 }));

    const error = await captureRejection(service.update(owner, VENUE_UUID, dto({ version: 1, name: 'Eski' })));

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ error: 'Conflict', code: 'version_conflict' });
    expect(orm.find('getRawOne', 'Venue')).toBeUndefined();
  });

  it('çakışmada sahibin değişikliği sessizce üzerine yazılmaz (detay okunmaz, güncelleme 1 kez denenir)', async () => {
    const { service, orm } = setup(editorHandler({ affected: 0 }));

    await expect(service.update(owner, VENUE_UUID, dto({ version: 1, name: 'Eski' }))).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(orm.filter('execute', 'Venue')).toHaveLength(1);
  });

  it('sahibi olmayan ve admin olmayan kullanıcı için 403 döner ve güncelleme çalıştırılmaz', async () => {
    const { service, orm } = setup(editorHandler({ ownerUserId: OTHER_ID, role: 'parent' }));

    const error = await captureRejection(service.update(owner, VENUE_UUID, dto({ version: 1, name: 'X' })));

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getStatus()).toBe(403);
    expect(orm.filter('execute', 'Venue')).toHaveLength(0);
  });

  it('admin, sahibi olmayan bir ilanı güncelleyebilir', async () => {
    const { service, orm } = setup(editorHandler({ ownerUserId: OTHER_ID, role: 'admin' }));

    await service.update({ id: OWNER_ID }, VENUE_UUID, dto({ version: 1, name: 'Admin Düzeltmesi' }));

    expect(orm.filter('execute', 'Venue')).toHaveLength(1);
  });

  it('enlem (lat) değişikliği 400 döner ve güncelleme çalıştırılmaz', async () => {
    const { service, orm } = setup(editorHandler());

    const error = await captureRejection(service.update(owner, VENUE_UUID, dto({ version: 1, lat: 41.0 })));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getStatus()).toBe(400);
    expect(orm.filter('execute', 'Venue')).toHaveLength(0);
  });

  it('boylam (lng) değişikliği 400 döner ve güncelleme çalıştırılmaz', async () => {
    const { service, orm } = setup(editorHandler());

    await expect(service.update(owner, VENUE_UUID, dto({ version: 1, lng: 29.0 }))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(orm.filter('execute', 'Venue')).toHaveLength(0);
  });

  it('ilan bulunamazsa 404 döner', async () => {
    const { service, orm } = setup(() => undefined);

    await expect(service.update(owner, VENUE_UUID, dto({ version: 1 }))).rejects.toBeInstanceOf(NotFoundException);
    expect(orm.filter('execute', 'Venue')).toHaveLength(0);
  });
});
