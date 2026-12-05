import { HttpException, NotFoundException } from '@nestjs/common';
import { createOrm, type OrmCall, type OrmHandler } from '../../../test/orm-mock';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import type { UsersService } from '../users/users.service';
import { ReviewsService, statusAfterEdit } from './reviews.service';

const REVIEW_ID = '7d1e2f3a-4b5c-4d6e-8f70-123456789abc';
const user: AuthenticatedUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };

function setup(handler: OrmHandler = () => undefined) {
  const orm = createOrm(handler);
  const usersService = {
    requireOnboarded: jest.fn().mockResolvedValue({}),
  } as unknown as UsersService;
  const removeObjects = jest.fn().mockResolvedValue(true);
  const supabaseAdmin = { removeObjects } as unknown as SupabaseAdminService;
  return {
    service: new ReviewsService(orm.dataSource, usersService, supabaseAdmin),
    orm,
    transaction: (orm.dataSource as { transaction: jest.Mock }).transaction,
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
    const { service, orm, transaction } = setup();

    const error = await captureRejection(service.markHelpful(user, REVIEW_ID));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getStatus()).toBe(404);
    expect(orm.find('findOne', 'Review')?.args[0]).toMatchObject({
      where: { id: REVIEW_ID, status: 'published' },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('kendi yorumunu faydalı işaretleme 403 own_review döner ve oy kaydetmez', async () => {
    const { service, transaction } = setup((q) => (q.op === 'findOne' ? { userId: user.id } : undefined));

    const error = await captureRejection(service.markHelpful(user, REVIEW_ID));

    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({ code: 'own_review' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('yayınlanmamış (pending/rejected) review için 404 döner ve oy kaydetmez', async () => {
    // The row exists, but only a status-agnostic lookup would find it.
    const { service, transaction } = setup((q: OrmCall) => {
      if (q.op !== 'findOne') return undefined;
      const where = (q.args[0] as { where: { status?: string } }).where;
      return where.status === 'published' ? null : { userId: 'someone-else' };
    });

    const error = await captureRejection(service.markHelpful(user, REVIEW_ID));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getStatus()).toBe(404);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('var olan review için yeni faydalı oyu kaydeder ve sayacı veritabanında artırır', async () => {
    const { service, orm } = setup((q: OrmCall) => {
      if (q.op === 'findOne') return { userId: 'someone-else' };
      if (q.entity === 'ReviewHelpful') return { raw: [{ review_id: REVIEW_ID }] };
      if (q.entity === 'Review' && q.kind === 'update') return { raw: [{ helpful_count: 4 }], affected: 1 };
    });

    await expect(service.markHelpful(user, REVIEW_ID)).resolves.toEqual({
      helpful: true,
      helpfulCount: 4,
    });
    const vote = orm.find('execute', 'ReviewHelpful');
    expect(vote?.values).toEqual({ reviewId: REVIEW_ID, userId: user.id });
    expect(vote?.chain.map((c) => c.method)).toContain('orIgnore');
    const increment = orm.calls.find((c) => c.entity === 'Review' && c.kind === 'update');
    expect((increment?.values as { helpfulCount: () => string }).helpfulCount()).toBe('helpful_count + 1');
    expect(increment?.inTransaction).toBe(true);
    expect(increment?.chain).toContainEqual({ method: 'returning', args: [['helpfulCount']] });
  });

  it('tekrarlanan oy (ON CONFLICT DO NOTHING) sayacı artırmaz, güncel sayıyı döndürür', async () => {
    const { service, orm } = setup((q: OrmCall) => {
      if (q.op === 'findOne') {
        const select = (q.args[0] as { select: Record<string, boolean> }).select;
        return select.helpfulCount ? { helpfulCount: 7 } : { userId: 'someone-else' };
      }
      if (q.entity === 'ReviewHelpful') return { raw: [] };
    });

    await expect(service.markHelpful(user, REVIEW_ID)).resolves.toEqual({ helpful: true, helpfulCount: 7 });
    expect(orm.calls.find((c) => c.entity === 'Review' && c.kind === 'update')).toBeUndefined();
  });
});

describe('ReviewsService.create', () => {
  const VENUE_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const clean = 'Harika bir mekan, çocuklar çok eğlendi ve personel ilgiliydi.';

  /** `insert` answers the INSERT INTO reviews; the re-read inside the transaction returns an empty review row. */
  function createSetup(insert: () => unknown) {
    return setup((q: OrmCall) => {
      if (q.op === 'existsBy' && q.entity === 'Venue') return true;
      if (q.op === 'insert' && q.entity === 'Review') return insert();
      if (q.op === 'getRawOne' && q.entity === 'Review') return { id: REVIEW_ID, display_name: null, status: 'published' };
    });
  }

  it('aynı mekana ikinci yorum 409 review_exists döner (unique ihlali)', async () => {
    const { service } = createSetup(() => {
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
    const { service, orm } = createSetup(() => ({ identifiers: [{ id: REVIEW_ID }], raw: [] }));

    const review = await service.create(user, VENUE_ID, { overallRating: 4, comment });

    const insertCall = orm.find('insert', 'Review');
    expect(insertCall?.inTransaction).toBe(true);
    expect(insertCall?.args[0]).toMatchObject({
      status,
      moderationReason: status === 'pending' ? 'link' : null,
    });
    expect(review.authorName).toBe('Parent');
  });

  it('yeni fotoğraflar pending olarak eklenir', async () => {
    const SUPABASE_URL = 'http://127.0.0.1:54321';
    const original = process.env.SUPABASE_URL;
    process.env.SUPABASE_URL = SUPABASE_URL;
    try {
      const path = `${user.id}/${VENUE_ID}/00000001-0000-4000-8000-000000000000.png`;
      const url = `${SUPABASE_URL}/storage/v1/object/public/review-photos/${path}`;
      const { service, orm } = createSetup(() => ({ identifiers: [{ id: REVIEW_ID }], raw: [] }));

      await service.create(user, VENUE_ID, { overallRating: 4, comment: clean, photos: [url] });

      const photoCall = orm.find('execute', 'ReviewPhoto');
      expect(photoCall?.chain.map((c) => c.method)).toContain('orIgnore');
      expect(photoCall?.values).toEqual([
        { reviewId: REVIEW_ID, userId: user.id, storagePath: path, url, position: 0, status: 'pending' },
      ]);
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
