import { HttpException } from '@nestjs/common';
import type { DatabaseService } from '../../database/database.service';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import { AdminService } from './admin.service';

const ADMIN = { id: 'aaaaaaaa-0000-4000-8000-000000000001' };
const ID = '11111111-2222-4333-8444-555555555555';

type Handler = (sql: string, params?: unknown[]) => { rowCount?: number; rows?: unknown[] } | undefined;

/** Every statement (pool and transaction client) goes through `handler`; unmatched ones return no rows. */
function setup(handler: Handler) {
  const query = jest.fn(async (sql: string, params?: unknown[]) => {
    const result = handler(sql, params) ?? {};
    return { rowCount: result.rowCount ?? result.rows?.length ?? 0, rows: result.rows ?? [] };
  });
  const db = {
    query,
    transaction: jest.fn(async (fn: (c: { query: typeof query }) => Promise<unknown>) => fn({ query })),
  } as unknown as DatabaseService;
  const removeObjects = jest.fn().mockResolvedValue(true);
  const service = new AdminService(db, { removeObjects } as unknown as SupabaseAdminService);
  const calls = (needle: string) => query.mock.calls.filter(([sql]) => String(sql).includes(needle));
  return { service, query, removeObjects, calls };
}

async function rejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

const reviewRow = {
  id: ID,
  venue_id: 'v1',
  venue_name: 'Park',
  venue_slug: 'park',
  user_id: 'u1',
  author_name: 'Ayşe',
  overall_rating: 4,
  comment: 'x',
  status: 'published',
  moderation_reason: 'link',
  report_count: 2,
  created_at: new Date(),
  photos: [{ id: 'p1', url: 'http://x/p1.png', status: 'pending', createdAt: '2026-11-18T00:00:00Z' }],
};

describe('AdminService.decideReview', () => {
  it('approve → published ve audit satırı yazılır', async () => {
    const { service, calls } = setup((sql) => {
      if (sql.startsWith('UPDATE reviews')) return { rowCount: 1, rows: [{ id: ID }] };
      if (sql.includes('FROM reviews r')) return { rows: [reviewRow] };
    });

    const result = await service.decideReview(ADMIN, ID, 'approve', 'ok');

    expect(calls('UPDATE reviews')[0][1]).toEqual([ID, 'published']);
    expect(calls('INSERT INTO moderation_actions')[0][1]).toEqual([ADMIN.id, 'review', ID, 'approve', 'ok']);
    expect(result).toMatchObject({
      id: ID,
      venueSlug: 'park',
      moderationReason: 'link',
      reportCount: 2,
      photos: [{ id: 'p1', reviewId: ID, venueName: 'Park', venueSlug: 'park', status: 'pending' }],
    });
  });

  it('reject → rejected', async () => {
    const { service, calls } = setup((sql) => {
      if (sql.startsWith('UPDATE reviews')) return { rowCount: 1, rows: [{ id: ID }] };
      if (sql.includes('FROM reviews r')) return { rows: [reviewRow] };
    });
    await service.decideReview(ADMIN, ID, 'reject');
    expect(calls('UPDATE reviews')[0][1]).toEqual([ID, 'rejected']);
  });

  it('olmayan veya removed yorum 404 döner ve audit yazılmaz', async () => {
    const { service, calls } = setup(() => ({ rowCount: 0, rows: [] }));
    const error = await rejection(service.decideReview(ADMIN, ID, 'approve'));
    expect(error.getStatus()).toBe(404);
    expect(calls('INSERT INTO moderation_actions')).toHaveLength(0);
  });
});

describe('AdminService.decidePhoto', () => {
  const photoRow = { id: ID, review_id: 'r1', venue_name: 'Park', venue_slug: 'park', url: 'u', status: 'rejected', created_at: new Date() };

  it('reject: status rejected, storage objesi silinir', async () => {
    const { service, calls, removeObjects } = setup((sql) => {
      if (sql.includes('FOR UPDATE')) return { rows: [{ status: 'pending', storage_path: 'u/v/a.png' }] };
      if (sql.includes('FROM review_photos p')) return { rows: [photoRow] };
    });

    await service.decidePhoto(ADMIN, ID, 'reject');

    expect(calls('UPDATE review_photos')[0][1]).toEqual([ID, 'rejected']);
    expect(removeObjects).toHaveBeenCalledWith('review-photos', ['u/v/a.png']);
  });

  it('approve: storage dokunulmaz', async () => {
    const { service, calls, removeObjects } = setup((sql) => {
      if (sql.includes('FOR UPDATE')) return { rows: [{ status: 'pending', storage_path: 'u/v/a.png' }] };
      if (sql.includes('FROM review_photos p')) return { rows: [{ ...photoRow, status: 'approved' }] };
    });

    const result = await service.decidePhoto(ADMIN, ID, 'approve');

    expect(calls('UPDATE review_photos')[0][1]).toEqual([ID, 'approved']);
    expect(removeObjects).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'approved', url: 'u' });
  });

  it('silinmiş (rejected) foto tekrar approve edilemez: 409 photo_rejected', async () => {
    const { service, calls } = setup((sql) => {
      if (sql.includes('FOR UPDATE')) return { rows: [{ status: 'rejected', storage_path: 'p' }] };
    });
    const error = await rejection(service.decidePhoto(ADMIN, ID, 'approve'));
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'photo_rejected' });
    expect(calls('UPDATE review_photos')).toHaveLength(0);
  });

  it('olmayan foto 404 döner', async () => {
    const { service } = setup(() => ({ rows: [] }));
    expect((await rejection(service.decidePhoto(ADMIN, ID, 'reject'))).getStatus()).toBe(404);
  });
});

describe('AdminService.decideVenue', () => {
  it.each([
    ['publish', 'published'],
    ['suspend', 'suspended'],
    ['reject', 'draft'],
  ] as const)('%s → %s', async (decision, status) => {
    const { service, calls } = setup((sql) => {
      if (sql.startsWith('UPDATE venues')) return { rowCount: 1, rows: [{ id: ID }] };
      if (sql.includes('FROM venues v')) {
        return { rows: [{ id: ID, slug: 's', name: 'N', city: 'C', district: null, venue_type: 'cafe', status, owner_user_id: null, owner_display_name: null, created_at: new Date(), updated_at: new Date() }] };
      }
    });

    const result = await service.decideVenue(ADMIN, ID, decision, 'n');

    expect(calls('UPDATE venues')[0][1]).toEqual([ID, status]);
    expect(calls('INSERT INTO moderation_actions')[0][1]).toEqual([ADMIN.id, 'venue', ID, decision, 'n']);
    expect(result).toMatchObject({ id: ID, status, ownerDisplayName: null });
  });
});

describe('AdminService.resolveReport', () => {
  const reportRow = (type: string, status = 'open') => ({ target_type: type, target_id: 'tgt', status });
  const adminReportRow = {
    id: ID, target_type: 'review', target_id: 'tgt', reason: 'spam', details: null, status: 'resolved',
    reporter_id: null, created_at: new Date(), review_comment: 'Çok kötü bir yer', review_status: 'rejected',
    review_venue_name: 'Park', review_venue_slug: 'park', photo_url: null, photo_status: null,
    photo_venue_name: null, photo_venue_slug: null, venue_name: null, venue_slug: null, venue_status: null,
  };

  function resolveSetup(type: string, status = 'open') {
    return setup((sql) => {
      if (sql.includes('FOR UPDATE')) return { rows: [reportRow(type, status)] };
      if (sql.includes("SET status = 'resolved'")) return { rows: [{ id: ID }, { id: 'sibling' }] };
      if (sql.startsWith('UPDATE review_photos')) return { rows: [{ storage_path: 'u/v/a.png' }] };
      if (sql.includes('FROM reports rp')) return { rows: [adminReportRow] };
    });
  }

  it('dismiss yalnızca bu raporu kapatır, hedefe dokunmaz', async () => {
    const { service, calls } = resolveSetup('review');
    await service.resolveReport(ADMIN, ID, 'dismiss', 'asılsız');
    expect(calls("SET status = 'dismissed'")).toHaveLength(1);
    expect(calls('UPDATE reviews')).toHaveLength(0);
    expect(calls('INSERT INTO moderation_actions')[0][1]).toEqual([ADMIN.id, 'report', ID, 'dismiss', 'asılsız']);
  });

  it('remove_content review → rejected; aynı hedefin diğer açık raporları resolved, hepsi audit edilir', async () => {
    const { service, calls } = resolveSetup('review');

    const result = await service.resolveReport(ADMIN, ID, 'remove_content');

    expect(calls('UPDATE reviews')[0][1]).toEqual(['tgt']);
    expect(calls("SET status = 'resolved'")[0][1]).toEqual(['review', 'tgt']);
    // content action + one row per closed report (this one and its sibling)
    expect(calls('INSERT INTO moderation_actions')).toHaveLength(3);
    expect(result.target).toEqual({ title: 'Park: Çok kötü bir yer', url: '/mekan/park', status: 'rejected' });
  });

  it('remove_content photo → rejected ve storage objesi silinir', async () => {
    const { service, removeObjects } = resolveSetup('photo');
    await service.resolveReport(ADMIN, ID, 'remove_content');
    expect(removeObjects).toHaveBeenCalledWith('review-photos', ['u/v/a.png']);
  });

  it('remove_content venue → suspended', async () => {
    const { service, calls } = resolveSetup('venue');
    await service.resolveReport(ADMIN, ID, 'remove_content');
    expect(calls("UPDATE venues SET status = 'suspended'")).toHaveLength(1);
  });

  it.each(['resolved', 'dismissed'])('%s rapor tekrar işlenemez: 409 report_closed', async (status) => {
    const { service } = resolveSetup('review', status);
    const error = await rejection(service.resolveReport(ADMIN, ID, 'dismiss'));
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'report_closed' });
  });

  it('olmayan rapor 404', async () => {
    const { service } = setup(() => ({ rows: [] }));
    expect((await rejection(service.resolveReport(ADMIN, ID, 'dismiss'))).getStatus()).toBe(404);
  });
});

describe('AdminService.setRole', () => {
  it('admin kendi rolünü değiştiremez (403 cannot_change_own_role)', async () => {
    const { service, query } = setup(() => ({ rows: [] }));
    const error = await rejection(service.setRole(ADMIN, ADMIN.id, 'parent'));
    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({ code: 'cannot_change_own_role' });
    expect(query).not.toHaveBeenCalled();
  });

  it('başka kullanıcıya rol atar ve audit yazar', async () => {
    const { service, calls } = setup((sql) => {
      if (sql.startsWith('UPDATE users')) {
        return { rows: [{ id: ID, email: 'a@b.c', display_name: 'A', role: 'admin' }] };
      }
    });
    await expect(service.setRole(ADMIN, ID, 'admin')).resolves.toEqual({
      id: ID, email: 'a@b.c', displayName: 'A', role: 'admin',
    });
    expect(calls('INSERT INTO moderation_actions')[0][1]).toEqual([ADMIN.id, 'user', ID, 'set_role:admin', null]);
  });

  it('olmayan/silinmiş kullanıcı 404', async () => {
    const { service } = setup(() => ({ rows: [] }));
    expect((await rejection(service.setRole(ADMIN, ID, 'admin'))).getStatus()).toBe(404);
  });
});

describe('AdminService listeleri', () => {
  it('Paginated şekli ve hasMore', async () => {
    const { service } = setup((sql) => {
      if (sql.startsWith('SELECT count(*)::int AS total')) return { rows: [{ total: 3 }] };
      return { rows: [reviewRow, reviewRow] };
    });
    const page = await service.listReviews('pending', 1, 2);
    expect(page).toMatchObject({ page: 1, limit: 2, total: 3, hasMore: true });
    expect(page.items).toHaveLength(2);
  });

  it('bekleyen kuyruk eskiden yeniye, geçmiş listeleri yeniden eskiye sıralanır', async () => {
    const { service, calls } = setup(() => ({ rows: [] }));
    await service.listReviews('pending', 1, 20);
    await service.listReviews('published', 1, 20);
    const orders = calls('ORDER BY').map(([sql]) => /ORDER BY r\.created_at (ASC|DESC)/.exec(String(sql))?.[1]);
    expect(orders).toEqual(['ASC', 'DESC']);
  });

  it("açık rapor listesi 'reviewing' durumunu da kapsar", async () => {
    const { service, calls } = setup(() => ({ rows: [] }));
    await service.listReports('open', 1, 20);
    expect(calls('rp.status = ANY')[0][1]).toEqual([['open', 'reviewing'], 20, 0]);
  });

  it('summary dört sayıyı döndürür', async () => {
    const { service } = setup(() => ({
      rows: [{ pending_reviews: 1, pending_photos: 2, pending_venues: 3, open_reports: 4 }],
    }));
    await expect(service.summary()).resolves.toEqual({
      pendingReviews: 1, pendingPhotos: 2, pendingVenues: 3, openReports: 4,
    });
  });
});
