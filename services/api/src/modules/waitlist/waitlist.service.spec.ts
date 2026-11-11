import { ConflictException, HttpException } from '@nestjs/common';
import type { DatabaseService } from '../../database/database.service';
import type { JoinWaitlistDto } from './dto/join-waitlist.dto';
import { WaitlistService } from './waitlist.service';

const dto: JoinWaitlistDto = {
  email: 'parent@example.com',
  city: 'Istanbul',
  locale: 'tr',
  consent: true,
};

function pgError(code: string, message = 'pg error'): Error {
  return Object.assign(new Error(message), { code });
}

function setup(query: jest.Mock) {
  const db = { query } as unknown as DatabaseService;
  return new WaitlistService(db);
}

async function captureRejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the promise to reject');
}

describe('WaitlistService.join', () => {
  it('pg 23505 (unique ihlali) hatasını 409 ConflictException olarak fırlatır', async () => {
    const query = jest.fn().mockRejectedValue(pgError('23505', 'duplicate key value'));
    const service = setup(query);

    const error = await captureRejection(service.join(dto));

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as HttpException).getStatus()).toBe(409);
    expect((error as HttpException).message).toBe('This email is already on the waitlist.');
  });

  it('23505 dışındaki veritabanı hatalarını olduğu gibi yeniden fırlatır', async () => {
    const original = pgError('23514', 'check constraint violated');
    const service = setup(jest.fn().mockRejectedValue(original));

    const error = await captureRejection(service.join(dto));

    expect(error).toBe(original);
    expect(error).not.toBeInstanceOf(ConflictException);
  });

  it('yeni kayıt başarılıysa e-posta, şehir, dil ve oluşturulma zamanını döndürür', async () => {
    const createdAt = new Date('2026-01-15T10:00:00.000Z');
    const query = jest.fn().mockResolvedValue({
      rowCount: 1,
      rows: [{ email: dto.email, city: 'Istanbul', locale: 'tr', created_at: createdAt }],
    });
    const service = setup(query);

    await expect(service.join(dto)).resolves.toEqual({
      email: dto.email,
      city: 'Istanbul',
      locale: 'tr',
      createdAt,
    });
  });

  it('boş şehir alanını NULL olarak saklar', async () => {
    const query = jest.fn().mockResolvedValue({
      rowCount: 1,
      rows: [{ email: dto.email, city: null, locale: null, created_at: new Date(0) }],
    });
    const service = setup(query);

    await service.join({ ...dto, city: '', locale: undefined });

    const [, params] = query.mock.calls[0];
    expect(params).toEqual([dto.email, null, null, true]);
  });
});
