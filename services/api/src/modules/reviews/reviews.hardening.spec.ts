import { HttpException } from '@nestjs/common';
import type { FindOperator } from 'typeorm';
import { createOrm, type OrmCall, type OrmHandler } from '../../../test/orm-mock';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import type { UsersService } from '../users/users.service';
import { ReviewsService } from './reviews.service';

const REVIEW_ID = '7d1e2f3a-4b5c-4d6e-8f70-123456789abc';
const VENUE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const user: AuthenticatedUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };

function setup(handler: OrmHandler = () => undefined) {
  const orm = createOrm(handler);
  const usersService = {
    requireOnboarded: jest.fn().mockResolvedValue({}),
  } as unknown as UsersService;
  const removeObjects = jest.fn().mockResolvedValue(true);
  const supabaseAdmin = { removeObjects } as unknown as SupabaseAdminService;
  return { service: new ReviewsService(orm.dataSource, usersService, supabaseAdmin), removeObjects, orm };
}

async function captureRejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

const duplicate = () => {
  throw Object.assign(new Error('duplicate key'), { code: '23505' });
};

describe('ReviewsService.report tekrarı', () => {
  it('aynı hedefi ikinci kez bildirmek 409 already_reported döner', async () => {
    const { service } = setup((q) => {
      if (q.op === 'existsBy') return true;
      if (q.op === 'insert') duplicate();
    });

    const error = await captureRejection(service.report(user, REVIEW_ID, { reason: 'spam' }));

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'already_reported' });
  });

  it('ilk bildirim kaydedilir', async () => {
    const { service, orm } = setup((q) => (q.op === 'existsBy' ? true : undefined));

    await expect(service.report(user, REVIEW_ID, { reason: 'spam' })).resolves.toEqual({
      reported: true,
    });
    expect(orm.find('insert', 'Report')?.args[0]).toEqual({
      reporterId: user.id,
      targetType: 'review',
      targetId: REVIEW_ID,
      reason: 'spam',
      details: null,
    });
  });

  it('beklenmeyen veritabanı hatası olduğu gibi yayılır', async () => {
    const { service } = setup((q) => {
      if (q.op === 'existsBy') return true;
      if (q.op === 'insert') throw Object.assign(new Error('boom'), { code: '08006' });
    });

    await expect(service.report(user, REVIEW_ID, { reason: 'spam' })).rejects.toThrow('boom');
  });
});

describe('ReviewsService.listForVenue görünürlük', () => {
  it('yayında olmayan mekanın yorumlarını listelemez ve saymaz', async () => {
    const { service, orm } = setup();

    await service.listForVenue(VENUE_ID, 1, 20);

    const queries = [orm.find('getRawMany', 'Review'), orm.find('getCount', 'Review')];
    expect(queries).toHaveLength(2);
    for (const q of queries) {
      expect(q?.text).toContain('v.status = :venueStatus');
      expect(q?.params).toMatchObject({ venueStatus: 'published', venueId: VENUE_ID, status: 'published' });
    }
  });
});

describe('ReviewsService.reportPhoto', () => {
  const PHOTO_ID = '5d1e2f3a-4b5c-4d6e-8f70-123456789abc';

  it('yalnızca approved fotoğraf bildirilebilir (yoksa 404)', async () => {
    const { service, orm } = setup();

    const error = await captureRejection(service.reportPhoto(user, PHOTO_ID, { reason: 'child_safety' }));

    expect(error.getStatus()).toBe(404);
    expect(orm.find('existsBy', 'ReviewPhoto')?.args[0]).toEqual({ id: PHOTO_ID, status: 'approved' });
  });

  it('aynı fotoğrafı ikinci kez bildirmek 409 already_reported döner', async () => {
    const { service } = setup((q) => {
      if (q.op === 'existsBy') return true;
      if (q.op === 'insert') duplicate();
    });

    const error = await captureRejection(service.reportPhoto(user, PHOTO_ID, { reason: 'spam' }));

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'already_reported' });
  });

  it("ilk bildirim target_type 'photo' ile kaydedilir", async () => {
    const { service, orm } = setup((q) => (q.op === 'existsBy' ? true : undefined));

    await expect(service.reportPhoto(user, PHOTO_ID, { reason: 'offensive' })).resolves.toEqual({ reported: true });
    expect(orm.find('insert', 'Report')?.args[0]).toMatchObject({ targetType: 'photo', targetId: PHOTO_ID });
  });
});

describe('ReviewsService fotoğraf temizliği', () => {
  const originalEnv = process.env;
  const SUPABASE_URL = 'http://127.0.0.1:54321';
  const objectName = (userId: string, n: number) =>
    `${userId}/${VENUE_ID}/0000000${n}-0000-4000-8000-000000000000.png`;
  const urlFor = (userId: string, n: number) =>
    `${SUPABASE_URL}/storage/v1/object/public/review-photos/${objectName(userId, n)}`;

  beforeEach(() => {
    process.env = { ...originalEnv, SUPABASE_URL };
  });
  afterEach(() => {
    process.env = originalEnv;
  });

  /** `storagePaths`: what review_photos holds for the review (rejected rows are never selected). */
  function removeSetup(owner: string, storagePaths: string[]) {
    return setup((q: OrmCall) => {
      if (q.op === 'findOne' && q.entity === 'Review') return { userId: owner };
      if (q.op === 'findOne' && q.entity === 'User') return { role: 'parent' };
      if (q.op === 'find' && q.entity === 'ReviewPhoto') return storagePaths.map((p) => ({ storagePath: p }));
    });
  }

  it('yorum silinince review-photos objeleri service role ile silinir', async () => {
    const { service, removeObjects, orm } = removeSetup(user.id, [objectName(user.id, 1), objectName(user.id, 2)]);

    await expect(service.remove(user, REVIEW_ID)).resolves.toEqual({ deleted: true });

    expect(orm.find('delete', 'Review')?.args).toEqual([{ id: REVIEW_ID }]);
    expect(removeObjects).toHaveBeenCalledWith('review-photos', [
      objectName(user.id, 1),
      objectName(user.id, 2),
    ]);
  });

  it('reddedilmiş fotoğraflar silme sorgusunda yer almaz (objeleri zaten silindi)', async () => {
    const { service, orm } = removeSetup(user.id, []);

    await service.remove(user, REVIEW_ID);

    const where = (orm.find('find', 'ReviewPhoto')?.args[0] as { where: { status: FindOperator<string> } }).where;
    expect(where.status.type).toBe('not');
    expect(where.status.value).toBe('rejected');
  });

  it('fotoğrafı olmayan yorumda storage çağrılmaz', async () => {
    const { service, removeObjects } = removeSetup(user.id, []);
    await service.remove(user, REVIEW_ID);
    expect(removeObjects).not.toHaveBeenCalled();
  });

  it('storage temizliği başarısız olsa da silme başarılı döner', async () => {
    const { service, removeObjects } = removeSetup(user.id, [objectName(user.id, 1)]);
    removeObjects.mockResolvedValue(false);

    await expect(service.remove(user, REVIEW_ID)).resolves.toEqual({ deleted: true });
  });

  /** `existing`: urls already in review_photos; `droppedPaths`: what the DELETE ... RETURNING hands back. */
  function updateSetup(existing: string[], droppedPaths: string[]) {
    return setup((q: OrmCall) => {
      if (q.op === 'findOne' && q.entity === 'Review') {
        return { userId: user.id, venueId: VENUE_ID, status: 'published', comment: null };
      }
      if (q.op === 'update' && q.entity === 'Review') return { affected: 1, raw: [] };
      if (q.op === 'find' && q.entity === 'ReviewPhoto') return existing.map((url) => ({ url }));
      if (q.kind === 'delete' && q.entity === 'ReviewPhoto') {
        return { raw: droppedPaths.map((p) => ({ storage_path: p })), affected: droppedPaths.length };
      }
      if (q.op === 'getRawOne') return { id: REVIEW_ID, display_name: 'A', status: 'published' };
    });
  }

  it('PATCH ile listeden çıkarılan fotoğraflar silinir, kalanlar korunur', async () => {
    const keep = urlFor(user.id, 1);
    const { service, removeObjects, orm } = updateSetup([keep, urlFor(user.id, 2)], [objectName(user.id, 2)]);

    await service.update(user, REVIEW_ID, { photos: [keep] });

    const deletion = orm.calls.find((c) => c.kind === 'delete' && c.entity === 'ReviewPhoto');
    expect(deletion?.text).toContain("status <> :rejected");
    expect(deletion?.params).toMatchObject({ reviewId: REVIEW_ID, keep: [keep], rejected: 'rejected' });
    // returning() takes property names; a column name would silently drop the RETURNING clause.
    expect(deletion?.chain).toContainEqual({ method: 'returning', args: [['storagePath']] });
    expect(removeObjects).toHaveBeenCalledWith('review-photos', [objectName(user.id, 2)]);
  });

  it('PATCH ile gelen yeni URL pending eklenir; zaten kayıtlı (örn. reddedilmiş) URL yeniden eklenmez', async () => {
    const known = urlFor(user.id, 1);
    const fresh = urlFor(user.id, 3);
    const { service, orm } = updateSetup([known], []);

    await service.update(user, REVIEW_ID, { photos: [known, fresh] });

    const insert = orm.calls.find((c) => c.kind === 'insert' && c.entity === 'ReviewPhoto');
    expect(insert?.values).toEqual([
      { reviewId: REVIEW_ID, userId: user.id, storagePath: objectName(user.id, 3), url: fresh, position: 1, status: 'pending' },
    ]);
  });

  it('PATCH photos göndermezse hiçbir obje silinmez; verilmeyen alanlar güncellenmez', async () => {
    const keep = urlFor(user.id, 1);
    const { service, removeObjects, orm } = updateSetup([keep], []);

    await service.update(user, REVIEW_ID, { overallRating: 4 });

    expect(removeObjects).not.toHaveBeenCalled();
    expect(orm.find('update', 'Review')?.args[1]).toEqual({
      status: 'published',
      moderationReason: null,
      overallRating: 4,
    });
  });
});
