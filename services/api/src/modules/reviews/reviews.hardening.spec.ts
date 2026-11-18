import { HttpException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { DatabaseService } from '../../database/database.service';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import type { UsersService } from '../users/users.service';
import { ReviewsService } from './reviews.service';

const REVIEW_ID = '7d1e2f3a-4b5c-4d6e-8f70-123456789abc';
const VENUE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const user: AuthenticatedUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };
const OTHER_USER = '99999999-2222-4333-8444-555555555555';

function setup(query: jest.Mock, transaction: jest.Mock = jest.fn()) {
  const db = { query, transaction } as unknown as DatabaseService;
  const usersService = {
    requireOnboarded: jest.fn().mockResolvedValue({}),
  } as unknown as UsersService;
  const removeObjects = jest.fn().mockResolvedValue(true);
  const supabaseAdmin = { removeObjects } as unknown as SupabaseAdminService;
  return { service: new ReviewsService(db, usersService, supabaseAdmin), removeObjects };
}

async function captureRejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

describe('ReviewsService.report tekrarı', () => {
  it('aynı hedefi ikinci kez bildirmek 409 already_reported döner', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.startsWith('SELECT 1 FROM reviews')) return { rowCount: 1, rows: [{}] };
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    });
    const { service } = setup(query);

    const error = await captureRejection(service.report(user, REVIEW_ID, { reason: 'spam' }));

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'already_reported' });
  });

  it('ilk bildirim kaydedilir', async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 1, rows: [{}] });
    const { service } = setup(query);

    await expect(service.report(user, REVIEW_ID, { reason: 'spam' })).resolves.toEqual({
      reported: true,
    });
  });

  it('beklenmeyen veritabanı hatası olduğu gibi yayılır', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.startsWith('SELECT 1 FROM reviews')) return { rowCount: 1, rows: [{}] };
      throw Object.assign(new Error('boom'), { code: '08006' });
    });
    const { service } = setup(query);

    await expect(service.report(user, REVIEW_ID, { reason: 'spam' })).rejects.toThrow('boom');
  });
});

describe('ReviewsService.listForVenue görünürlük', () => {
  it('yayında olmayan mekanın yorumlarını listelemez ve saymaz', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const { service } = setup(query);

    await service.listForVenue(VENUE_ID, 1, 20);

    expect(query).toHaveBeenCalledTimes(2);
    for (const [sql] of query.mock.calls) {
      expect(String(sql)).toContain("v.status = 'published'");
    }
  });
});

describe('ReviewsService.reportPhoto', () => {
  const PHOTO_ID = '5d1e2f3a-4b5c-4d6e-8f70-123456789abc';

  it('yalnızca approved fotoğraf bildirilebilir (yoksa 404)', async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 0, rows: [] });
    const { service } = setup(query);

    const error = await captureRejection(service.reportPhoto(user, PHOTO_ID, { reason: 'child_safety' }));

    expect(error.getStatus()).toBe(404);
    expect(String(query.mock.calls[0][0])).toContain("status = 'approved'");
  });

  it('aynı fotoğrafı ikinci kez bildirmek 409 already_reported döner', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.startsWith('SELECT 1 FROM review_photos')) return { rowCount: 1, rows: [{}] };
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    });
    const { service } = setup(query);

    const error = await captureRejection(service.reportPhoto(user, PHOTO_ID, { reason: 'spam' }));

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'already_reported' });
  });

  it("ilk bildirim target_type 'photo' ile kaydedilir", async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 1, rows: [{}] });
    const { service } = setup(query);

    await expect(service.reportPhoto(user, PHOTO_ID, { reason: 'offensive' })).resolves.toEqual({ reported: true });
    expect(String(query.mock.calls[1][0])).toContain("'photo'");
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
    const query = jest.fn(async (sql: string) => {
      if (sql.startsWith('SELECT user_id FROM reviews')) {
        return { rowCount: 1, rows: [{ user_id: owner }] };
      }
      if (sql.startsWith('SELECT storage_path FROM review_photos')) {
        return { rowCount: storagePaths.length, rows: storagePaths.map((p) => ({ storage_path: p })) };
      }
      if (sql.startsWith('SELECT role')) return { rowCount: 1, rows: [{ role: 'parent' }] };
      return { rowCount: 1, rows: [] };
    });
    return { ...setup(query), query };
  }

  it('yorum silinince review-photos objeleri service role ile silinir', async () => {
    const { service, removeObjects } = removeSetup(user.id, [objectName(user.id, 1), objectName(user.id, 2)]);

    await expect(service.remove(user, REVIEW_ID)).resolves.toEqual({ deleted: true });

    expect(removeObjects).toHaveBeenCalledWith('review-photos', [
      objectName(user.id, 1),
      objectName(user.id, 2),
    ]);
  });

  it('reddedilmiş fotoğraflar silme sorgusunda yer almaz (objeleri zaten silindi)', async () => {
    const { service, query } = removeSetup(user.id, []);

    await service.remove(user, REVIEW_ID);

    const select = query.mock.calls.find(([sql]) => String(sql).startsWith('SELECT storage_path'));
    expect(String(select?.[0])).toContain("status <> 'rejected'");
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
    const clientQuery = jest.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.startsWith('UPDATE reviews')) return { rowCount: 1, rows: [] };
      if (sql.startsWith('SELECT url FROM review_photos')) {
        return { rowCount: existing.length, rows: existing.map((url) => ({ url })) };
      }
      if (sql.startsWith('DELETE FROM review_photos')) {
        return { rowCount: droppedPaths.length, rows: droppedPaths.map((p) => ({ storage_path: p })) };
      }
      return { rowCount: 1, rows: [{ id: REVIEW_ID, photo_items: [], status: 'published' }] };
    });
    const query = jest.fn(async () => ({
      rowCount: 1,
      rows: [{ user_id: user.id, venue_id: VENUE_ID, status: 'published', comment: null }],
    }));
    const transaction = jest.fn(async (fn: (c: { query: typeof clientQuery }) => Promise<unknown>) =>
      fn({ query: clientQuery }),
    );
    return { ...setup(query, transaction), clientQuery };
  }

  it('PATCH ile listeden çıkarılan fotoğraflar silinir, kalanlar korunur', async () => {
    const keep = urlFor(user.id, 1);
    const { service, removeObjects } = updateSetup([keep, urlFor(user.id, 2)], [objectName(user.id, 2)]);

    await service.update(user, REVIEW_ID, { photos: [keep] });

    expect(removeObjects).toHaveBeenCalledWith('review-photos', [objectName(user.id, 2)]);
  });

  it('PATCH ile gelen yeni URL pending eklenir; zaten kayıtlı (örn. reddedilmiş) URL yeniden eklenmez', async () => {
    const known = urlFor(user.id, 1);
    const fresh = urlFor(user.id, 3);
    const { service, clientQuery } = updateSetup([known], []);

    await service.update(user, REVIEW_ID, { photos: [known, fresh] });

    const insert = clientQuery.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO review_photos'));
    expect(insert?.[1]).toEqual([REVIEW_ID, user.id, [objectName(user.id, 3)], [fresh], [1]]);
  });

  it('PATCH photos göndermezse hiçbir obje silinmez', async () => {
    const keep = urlFor(user.id, 1);
    const { service, removeObjects } = updateSetup([keep], []);

    await service.update(user, REVIEW_ID, { overallRating: 4 });

    expect(removeObjects).not.toHaveBeenCalled();
  });
});
