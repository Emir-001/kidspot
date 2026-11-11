import { HttpException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { DatabaseService } from '../../database/database.service';
import type { UsersService } from '../users/users.service';
import { ReviewsService } from './reviews.service';

const REVIEW_ID = '7d1e2f3a-4b5c-4d6e-8f70-123456789abc';
const user: AuthenticatedUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };

function setup(query: jest.Mock, transaction: jest.Mock = jest.fn()) {
  const db = { query, transaction } as unknown as DatabaseService;
  const usersService = {
    ensureProfile: jest.fn().mockResolvedValue({}),
  } as unknown as UsersService;
  return { service: new ReviewsService(db, usersService), transaction };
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
      "SELECT 1 FROM reviews WHERE id = $1 AND status = 'published'",
      [REVIEW_ID],
    );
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
