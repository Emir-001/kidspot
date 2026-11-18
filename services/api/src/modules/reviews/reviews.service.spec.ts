import { HttpException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { DatabaseService } from '../../database/database.service';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import type { UsersService } from '../users/users.service';
import { ReviewsService, statusAfterEdit } from './reviews.service';

const REVIEW_ID = '7d1e2f3a-4b5c-4d6e-8f70-123456789abc';
const user: AuthenticatedUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };

function setup(query: jest.Mock, transaction: jest.Mock = jest.fn()) {
  const db = { query, transaction } as unknown as DatabaseService;
  const usersService = {
    requireOnboarded: jest.fn().mockResolvedValue({}),
  } as unknown as UsersService;
  const removeObjects = jest.fn().mockResolvedValue(true);
  const supabaseAdmin = { removeObjects } as unknown as SupabaseAdminService;
  return {
    service: new ReviewsService(db, usersService, supabaseAdmin),
    transaction,
    removeObjects,
  };
}

async function captureRejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

describe('ReviewsService.markHelpful', () => {
  it('olmayan bir review için 404 döner ve işlem açmaz', async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 0, rows: [] });
    const { service, transaction } = setup(query);

    const error = await captureRejection(service.markHelpful(user, REVIEW_ID));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getStatus()).toBe(404);
    expect(query).toHaveBeenCalledWith(
      "SELECT user_id FROM reviews WHERE id = $1 AND status = 'published'",
      [REVIEW_ID],
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('kendi yorumunu faydalı işaretleme 403 own_review döner ve oy kaydetmez', async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 1, rows: [{ user_id: user.id }] });
    const { service, transaction } = setup(query);

    const error = await captureRejection(service.markHelpful(user, REVIEW_ID));

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({ code: 'own_review' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('yayınlanmamış (pending/rejected) review için 404 döner ve oy kaydetmez', async () => {
    // The row exists, but only a status-agnostic lookup would find it.
    const query = jest.fn(async (sql: string) =>
      sql.includes("status = 'published'")
        ? { rowCount: 0, rows: [] }
        : { rowCount: 1, rows: [{ '?column?': 1 }] },
    );
    const { service, transaction } = setup(query);

    const error = await captureRejection(service.markHelpful(user, REVIEW_ID));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getStatus()).toBe(404);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('var olan review için yeni faydalı oyu kaydeder ve güncel sayıyı döndürür', async () => {
    const query = jest.fn().mockResolvedValue({ rowCount: 1, rows: [{ '?column?': 1 }] });
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ review_id: REVIEW_ID }] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ helpful_count: 4 }] }),
    };
    const transaction = jest.fn(async (fn: (c: typeof client) => Promise<unknown>) => fn(client));
    const { service } = setup(query, transaction);

    await expect(service.markHelpful(user, REVIEW_ID)).resolves.toEqual({
      helpful: true,
      helpfulCount: 4,
    });
  });
});

describe('ReviewsService.create', () => {
  const VENUE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const clean = 'Harika bir mekan, çocuklar çok eğlendi ve personel ilgiliydi.';

  /** `insert` answers the INSERT INTO reviews statement; every other statement inside the transaction returns an empty review row. */
  function createSetup(insert: () => Promise<unknown>) {
    const query = jest.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.startsWith('SELECT id FROM venues')) return { rowCount: 1, rows: [{ id: VENUE_ID }] };
      return insert();
    });
    const clientQuery = jest.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.includes('INSERT INTO reviews')) return insert();
      return { rowCount: 1, rows: [{ id: REVIEW_ID, photo_items: [], status: 'published' }] };
    });
    const transaction = jest.fn(async (fn: (c: { query: typeof clientQuery }) => Promise<unknown>) =>
      fn({ query: clientQuery }),
    );
    return { query, clientQuery, ...setup(query, transaction) };
  }

  it('aynı mekana ikinci yorum 409 review_exists döner (unique ihlali)', async () => {
    const { service } = createSetup(async () => {
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    });

    const error = await captureRejection(service.create(user, VENUE_ID, { overallRating: 5, comment: clean }));

    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'review_exists' });
  });

  it.each([
    [clean, 'published'],
    ['Detaylar için https://ornek.com sitesine bakın, çok güzel.', 'pending'],
  ])('moderasyon sonucunu status olarak yazar: %s → %s', async (comment, status) => {
    const { service, clientQuery } = createSetup(async () => ({ rowCount: 1, rows: [{ id: REVIEW_ID }] }));

    await service.create(user, VENUE_ID, { overallRating: 4, comment });

    const insertCall = clientQuery.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO reviews'));
    expect(insertCall?.[1]?.[8]).toBe(status);
    expect(insertCall?.[1]?.[9]).toBe(status === 'pending' ? 'link' : null);
  });

  it('yeni fotoğraflar pending olarak eklenir', async () => {
    const SUPABASE_URL = 'http://127.0.0.1:54321';
    const original = process.env.SUPABASE_URL;
    process.env.SUPABASE_URL = SUPABASE_URL;
    try {
      const path = `${user.id}/${VENUE_ID}/00000001-0000-4000-8000-000000000000.png`;
      const url = `${SUPABASE_URL}/storage/v1/object/public/review-photos/${path}`;
      const { service, clientQuery } = createSetup(async () => ({ rowCount: 1, rows: [{ id: REVIEW_ID }] }));

      await service.create(user, VENUE_ID, { overallRating: 4, comment: clean, photos: [url] });

      const photoCall = clientQuery.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO review_photos'));
      expect(String(photoCall?.[0])).toContain("'pending'");
      expect(photoCall?.[1]).toEqual([REVIEW_ID, user.id, [path], [url], [0]]);
    } finally {
      if (original === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = original;
    }
  });

  it('whitelist dışı foto URL 400 invalid_photo_url döner ve insert yapılmaz', async () => {
    const insert = jest.fn();
    const { service } = createSetup(insert);

    const error = await captureRejection(
      service.create(user, VENUE_ID, { overallRating: 4, photos: ['https://evil.example/x.png'] }),
    );

    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({ code: 'invalid_photo_url' });
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('statusAfterEdit', () => {
  it('temiz düzenleme yayınlanır, şüpheli düzenleme beklemeye alınır', () => {
    expect(statusAfterEdit('Gayet temiz ve güzel bir yer, tavsiye ederim.', 'pending')).toBe('published');
    expect(statusAfterEdit('Bilgi için bana yazın: anne@example.com olur.', 'published')).toBe('pending');
  });

  it('moderatörün reddettiği yorum düzenlenince doğrudan yayınlanmaz', () => {
    expect(statusAfterEdit('Gayet temiz ve güzel bir yer, tavsiye ederim.', 'rejected')).toBe('pending');
  });
});
