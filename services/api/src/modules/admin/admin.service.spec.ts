import { HttpException } from '@nestjs/common';
import type { FindOperator } from 'typeorm';
import { createOrm, type OrmCall, type OrmHandler } from '../../../test/orm-mock';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import { AdminService } from './admin.service';

const ADMIN = { id: 'aaaaaaaa-0000-4000-8000-000000000001' };
const ID = '11111111-2222-4333-8444-555555555555';

/** Every repository / query-builder operation goes through `handler`; unmatched ones return no rows. */
function setup(handler: OrmHandler) {
  const orm = createOrm(handler);
  const removeObjects = jest.fn().mockResolvedValue(true);
  const service = new AdminService(orm.dataSource, { removeObjects } as unknown as SupabaseAdminService);
  /** Audit rows (INSERT INTO moderation_actions), as `[adminId, targetType, targetId, action, note]`. */
  const audits = () =>
    orm.filter('insert', 'ModerationAction').map((c) => {
      const row = c.args[0] as Record<string, unknown>;
      return [row.adminId, row.targetType, row.targetId, row.action, row.note];
    });
  return { service, orm, removeObjects, audits };
}

async function rejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

/** Review row as selected by the admin review query (photos are loaded by a second query). */
const reviewRow = {
  id: ID,
  venue_id: 'v1',
  venue_name: 'Park',
  venue_slug: 'park',
  user_id: 'u1',
  display_name: 'Ayşe',
  overall_rating: 4,
  comment: 'x',
  status: 'published',
  moderation_reason: 'link',
  report_count: 2,
  created_at: new Date(),
};
const photoRow = { id: 'p1', review_id: ID, url: 'http://x/p1.png', status: 'pending', created_at: '2026-11-18T00:00:00Z' };

/** Answers the two review read queries (rows + their photos). */
const reviewReads = (q: OrmCall) => {
  if (q.op === 'getRawMany' && q.entity === 'Review') return [reviewRow];
  if (q.op === 'getRawMany' && q.entity === 'ReviewPhoto') return [photoRow];
  return undefined;
};

const setValues = (call: OrmCall | undefined) => call?.args[1] as Record<string, unknown>;

describe('AdminService.decideReview', () => {
  it('approve → published ve audit satırı yazılır', async () => {
    const { service, orm, audits } = setup((q) => {
      if (q.op === 'update' && q.entity === 'Review') return { affected: 1, raw: [] };
      return reviewReads(q);
    });

    const result = await service.decideReview(ADMIN, ID, 'approve', 'ok');

    const update = orm.find('update', 'Review');
    expect(update?.inTransaction).toBe(true);
    const criteria = update?.args[0] as { id: string; status: FindOperator<string> };
    expect(criteria.id).toBe(ID);
    // status <> 'removed'
    expect(criteria.status.type).toBe('not');
    expect(criteria.status.value).toBe('removed');
    expect(setValues(update)).toEqual({ status: 'published' });
    expect(audits()).toEqual([[ADMIN.id, 'review', ID, 'approve', 'ok']]);
    expect(orm.find('insert', 'ModerationAction')?.inTransaction).toBe(true);
    expect(result).toMatchObject({
      id: ID,
      venueSlug: 'park',
      authorName: 'Ayşe',
      moderationReason: 'link',
      reportCount: 2,
      photos: [
        {
          id: 'p1',
          reviewId: ID,
          venueName: 'Park',
          venueSlug: 'park',
          status: 'pending',
          createdAt: '2026-11-18T00:00:00Z',
        },
      ],
    });
  });

  it('reject → rejected', async () => {
    const { service, orm } = setup((q) => {
      if (q.op === 'update' && q.entity === 'Review') return { affected: 1, raw: [] };
      return reviewReads(q);
    });
    await service.decideReview(ADMIN, ID, 'reject');
    expect(setValues(orm.find('update', 'Review'))).toEqual({ status: 'rejected' });
  });

  it('olmayan veya removed yorum 404 döner ve audit yazılmaz', async () => {
    const { service, audits } = setup(() => undefined);
    const error = await rejection(service.decideReview(ADMIN, ID, 'approve'));
    expect(error.getStatus()).toBe(404);
    expect(audits()).toHaveLength(0);
  });

  it('isimsiz yazar "Parent" olarak gösterilir', async () => {
    const { service } = setup((q) => {
      if (q.op === 'update') return { affected: 1, raw: [] };
      if (q.op === 'getRawMany' && q.entity === 'Review') return [{ ...reviewRow, display_name: '' }];
    });
    await expect(service.decideReview(ADMIN, ID, 'approve')).resolves.toMatchObject({
      authorName: 'Parent',
      photos: [],
    });
  });
});

describe('AdminService.decidePhoto', () => {
  const adminPhotoRow = { id: ID, review_id: 'r1', venue_name: 'Park', venue_slug: 'park', url: 'u', status: 'rejected', created_at: new Date() };

  /** `current`: the row returned by the locked SELECT ... FOR UPDATE OF p. */
  function photoSetup(current: { status: string; storagePath: string } | null, after = adminPhotoRow) {
    return setup((q) => {
      if (q.op === 'getOne' && q.entity === 'ReviewPhoto') return current;
      if (q.op === 'getRawOne' && q.entity === 'ReviewPhoto') return after;
    });
  }

  it('reject: status rejected, storage objesi silinir', async () => {
    const { service, orm, removeObjects } = photoSetup({ status: 'pending', storagePath: 'u/v/a.png' });

    await service.decidePhoto(ADMIN, ID, 'reject');

    expect(orm.find('update', 'ReviewPhoto')?.args).toEqual([{ id: ID }, { status: 'rejected' }]);
    expect(removeObjects).toHaveBeenCalledWith('review-photos', ['u/v/a.png']);
  });

  it('karar satırı kilitlenerek okunur (FOR UPDATE OF p, transaction içinde)', async () => {
    const { service, orm } = photoSetup({ status: 'pending', storagePath: 'u/v/a.png' });

    await service.decidePhoto(ADMIN, ID, 'reject');

    const locked = orm.find('getOne', 'ReviewPhoto');
    expect(locked?.inTransaction).toBe(true);
    expect(locked?.chain).toContainEqual({ method: 'setLock', args: ['pessimistic_write', undefined, ['p']] });
    expect(locked?.text).toContain('r.status <> :removed');
    expect(locked?.params).toMatchObject({ id: ID, removed: 'removed' });
  });

  it('approve: storage dokunulmaz', async () => {
    const { service, orm, removeObjects } = photoSetup(
      { status: 'pending', storagePath: 'u/v/a.png' },
      { ...adminPhotoRow, status: 'approved' },
    );

    const result = await service.decidePhoto(ADMIN, ID, 'approve');

    expect(orm.find('update', 'ReviewPhoto')?.args).toEqual([{ id: ID }, { status: 'approved' }]);
    expect(removeObjects).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'approved', url: 'u' });
  });

  it('silinmiş (rejected) foto tekrar approve edilemez: 409 photo_rejected', async () => {
    const { service, orm } = photoSetup({ status: 'rejected', storagePath: 'p' });
    const error = await rejection(service.decidePhoto(ADMIN, ID, 'approve'));
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'photo_rejected' });
    expect(orm.find('update', 'ReviewPhoto')).toBeUndefined();
  });

  it('olmayan foto 404 döner', async () => {
    const { service } = photoSetup(null);
    expect((await rejection(service.decidePhoto(ADMIN, ID, 'reject'))).getStatus()).toBe(404);
  });
});

describe('AdminService.decideVenue', () => {
  it.each([
    ['publish', 'published'],
    ['suspend', 'suspended'],
    ['reject', 'draft'],
  ] as const)('%s → %s', async (decision, status) => {
    const { service, orm, audits } = setup((q) => {
      if (q.op === 'update' && q.entity === 'Venue') return { affected: 1, raw: [] };
      if (q.op === 'getRawOne' && q.entity === 'Venue') {
        return { id: ID, slug: 's', name: 'N', city: 'C', district: null, venue_type: 'cafe', status, owner_user_id: null, owner_display_name: null, created_at: new Date(), updated_at: new Date() };
      }
    });

    const result = await service.decideVenue(ADMIN, ID, decision, 'n');

    expect(orm.find('update', 'Venue')?.args).toEqual([{ id: ID }, { status }]);
    expect(audits()).toEqual([[ADMIN.id, 'venue', ID, decision, 'n']]);
    expect(result).toMatchObject({ id: ID, status, ownerDisplayName: null });
  });

  it('olmayan mekan 404 döner ve audit yazılmaz', async () => {
    const { service, audits } = setup(() => undefined);
    expect((await rejection(service.decideVenue(ADMIN, ID, 'publish'))).getStatus()).toBe(404);
    expect(audits()).toHaveLength(0);
  });
});

describe('AdminService.resolveReport', () => {
  const report = (targetType: string, status = 'open') => ({ id: ID, targetType, targetId: 'tgt', status });
  const adminReportRow = {
    id: ID, target_type: 'review', target_id: 'tgt', reason: 'spam', details: null, status: 'resolved',
    reporter_id: null, created_at: new Date(), review_comment: 'Çok kötü bir yer', review_status: 'rejected',
    review_venue_name: 'Park', review_venue_slug: 'park', photo_url: null, photo_status: null,
    photo_venue_name: null, photo_venue_slug: null, venue_name: null, venue_slug: null, venue_status: null,
  };

  function resolveSetup(type: string, status = 'open') {
    return setup((q) => {
      if (q.op === 'getOne' && q.entity === 'Report') return report(type, status);
      if (q.op === 'execute' && q.entity === 'Report' && q.kind === 'update') {
        return { raw: [{ id: ID }, { id: 'sibling' }], affected: 2 };
      }
      if (q.op === 'execute' && q.entity === 'ReviewPhoto') return { raw: [{ storage_path: 'u/v/a.png' }], affected: 1 };
      if (q.op === 'getRawOne' && q.entity === 'Report') return adminReportRow;
    });
  }

  it('rapor satırı kilitlenerek okunur (FOR UPDATE, transaction içinde)', async () => {
    const { service, orm } = resolveSetup('review');
    await service.resolveReport(ADMIN, ID, 'dismiss');
    const locked = orm.find('getOne', 'Report');
    expect(locked?.inTransaction).toBe(true);
    expect(locked?.lock).toBe('pessimistic_write');
    expect(locked?.params).toMatchObject({ id: ID, targets: ['review', 'photo', 'venue'] });
  });

  it('dismiss yalnızca bu raporu kapatır, hedefe dokunmaz', async () => {
    const { service, orm, audits } = resolveSetup('review');
    await service.resolveReport(ADMIN, ID, 'dismiss', 'asılsız');
    const dismissed = orm.filter('update', 'Report');
    expect(dismissed).toHaveLength(1);
    expect(dismissed[0].args[0]).toEqual({ id: ID });
    expect(setValues(dismissed[0]).status).toBe('dismissed');
    expect((setValues(dismissed[0]).resolvedAt as () => string)()).toBe('now()');
    expect(orm.find('update', 'Review')).toBeUndefined();
    expect(audits()).toEqual([[ADMIN.id, 'report', ID, 'dismiss', 'asılsız']]);
  });

  it('remove_content review → rejected; aynı hedefin diğer açık raporları resolved, hepsi audit edilir', async () => {
    const { service, orm, audits } = resolveSetup('review');

    const result = await service.resolveReport(ADMIN, ID, 'remove_content');

    const reviewUpdate = orm.find('update', 'Review');
    expect((reviewUpdate?.args[0] as { id: string }).id).toBe('tgt');
    expect(reviewUpdate?.args[1]).toEqual({ status: 'rejected' });
    const closing = orm.calls.find((c) => c.op === 'execute' && c.entity === 'Report' && c.kind === 'update');
    expect((closing?.values as { status: string }).status).toBe('resolved');
    expect(closing?.params).toMatchObject({ targetType: 'review', targetId: 'tgt', open: ['open', 'reviewing'] });
    expect(closing?.chain).toContainEqual({ method: 'returning', args: [['id']] });
    // content action + one row per closed report (this one and its sibling)
    expect(audits()).toHaveLength(3);
    expect(result.target).toEqual({ title: 'Park: Çok kötü bir yer', url: '/mekan/park', status: 'rejected' });
  });

  it('remove_content photo → rejected ve storage objesi silinir', async () => {
    const { service, orm, removeObjects } = resolveSetup('photo');
    await service.resolveReport(ADMIN, ID, 'remove_content');
    const photoUpdate = orm.find('execute', 'ReviewPhoto');
    expect(photoUpdate?.values).toEqual({ status: 'rejected' });
    expect(photoUpdate?.chain).toContainEqual({ method: 'returning', args: [['storagePath']] });
    expect(removeObjects).toHaveBeenCalledWith('review-photos', ['u/v/a.png']);
  });

  it('remove_content venue → suspended', async () => {
    const { service, orm } = resolveSetup('venue');
    await service.resolveReport(ADMIN, ID, 'remove_content');
    expect(orm.filter('update', 'Venue').map((c) => c.args)).toEqual([[{ id: 'tgt' }, { status: 'suspended' }]]);
  });

  it.each(['resolved', 'dismissed'])('%s rapor tekrar işlenemez: 409 report_closed', async (status) => {
    const { service } = resolveSetup('review', status);
    const error = await rejection(service.resolveReport(ADMIN, ID, 'dismiss'));
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'report_closed' });
  });

  it('olmayan rapor 404', async () => {
    const { service } = setup(() => undefined);
    expect((await rejection(service.resolveReport(ADMIN, ID, 'dismiss'))).getStatus()).toBe(404);
  });
});

describe('AdminService.setRole', () => {
  it('admin kendi rolünü değiştiremez (403 cannot_change_own_role)', async () => {
    const { service, orm } = setup(() => undefined);
    const error = await rejection(service.setRole(ADMIN, ADMIN.id, 'parent'));
    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({ code: 'cannot_change_own_role' });
    expect(orm.calls).toHaveLength(0);
  });

  it('başka kullanıcıya rol atar ve audit yazar', async () => {
    const { service, orm, audits } = setup((q) => {
      if (q.op === 'execute' && q.entity === 'User') {
        return { raw: [{ id: ID, email: 'a@b.c', display_name: 'A', role: 'admin' }], affected: 1 };
      }
    });
    await expect(service.setRole(ADMIN, ID, 'admin')).resolves.toEqual({
      id: ID, email: 'a@b.c', displayName: 'A', role: 'admin',
    });
    const update = orm.find('execute', 'User');
    expect(update?.text).toContain('deleted_at IS NULL');
    expect(update?.chain).toContainEqual({ method: 'returning', args: [['id', 'email', 'displayName', 'role']] });
    expect(audits()).toEqual([[ADMIN.id, 'user', ID, 'set_role:admin', null]]);
  });

  it('olmayan/silinmiş kullanıcı 404', async () => {
    const { service } = setup(() => undefined);
    expect((await rejection(service.setRole(ADMIN, ID, 'admin'))).getStatus()).toBe(404);
  });
});

describe('AdminService listeleri', () => {
  it('Paginated şekli ve hasMore', async () => {
    const { service } = setup((q) => {
      if (q.op === 'countBy' && q.entity === 'Review') return 3;
      if (q.op === 'getRawMany' && q.entity === 'Review') return [reviewRow, { ...reviewRow, id: 'other' }];
    });
    const page = await service.listReviews('pending', 1, 2);
    expect(page).toMatchObject({ page: 1, limit: 2, total: 3, hasMore: true });
    expect(page.items).toHaveLength(2);
  });

  it('bekleyen kuyruk eskiden yeniye, geçmiş listeleri yeniden eskiye sıralanır', async () => {
    const { service, orm } = setup(() => undefined);
    await service.listReviews('pending', 1, 20);
    await service.listReviews('published', 1, 20);
    const orders = orm
      .filter('getRawMany', 'Review')
      .map((c) => c.chain.find((step) => step.method === 'orderBy')?.args);
    expect(orders).toEqual([
      ['r.createdAt', 'ASC'],
      ['r.createdAt', 'DESC'],
    ]);
  });

  it("açık rapor listesi 'reviewing' durumunu da kapsar", async () => {
    const { service, orm } = setup(() => undefined);
    await service.listReports('open', 1, 20);
    const list = orm.find('getRawMany', 'Report');
    expect(list?.params).toMatchObject({ statuses: ['open', 'reviewing'] });
    expect(list?.chain).toContainEqual({ method: 'limit', args: [20] });
    expect(list?.chain).toContainEqual({ method: 'offset', args: [0] });
    const count = orm.find('countBy', 'Report')?.args[0] as { status: FindOperator<string[]> };
    expect(count.status.value).toEqual(['open', 'reviewing']);
  });

  it('summary dört sayıyı döndürür', async () => {
    const { service } = setup((q) => {
      if (q.op === 'countBy' && q.entity === 'Review') return 1;
      if (q.op === 'getCount' && q.entity === 'ReviewPhoto') return 2;
      if (q.op === 'countBy' && q.entity === 'Venue') return 3;
      if (q.op === 'countBy' && q.entity === 'Report') return 4;
    });
    await expect(service.summary()).resolves.toEqual({
      pendingReviews: 1, pendingPhotos: 2, pendingVenues: 3, openReports: 4,
    });
  });
});
