import { ConflictException, HttpException } from '@nestjs/common';
import { createOrm, type OrmCall } from '../../../test/orm-mock';
import { WaitlistEntry } from '../../database/entities';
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

/** `insert` answers the INSERT INTO waitlist (returns the RETURNING rows or throws). */
function setup(insert: () => unknown) {
  const orm = createOrm((q: OrmCall) => (q.kind === 'insert' ? insert() : undefined));
  return { service: new WaitlistService(orm.repo(WaitlistEntry)), orm };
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
    const { service } = setup(() => {
      throw pgError('23505', 'duplicate key value');
    });

    const error = await captureRejection(service.join(dto));

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as HttpException).getStatus()).toBe(409);
    expect((error as HttpException).message).toBe('This email is already on the waitlist.');
  });

  it('23505 dışındaki veritabanı hatalarını olduğu gibi yeniden fırlatır', async () => {
    const original = pgError('23514', 'check constraint violated');
    const { service } = setup(() => {
      throw original;
    });

    const error = await captureRejection(service.join(dto));

    expect(error).toBe(original);
    expect(error).not.toBeInstanceOf(ConflictException);
  });

  it('yeni kayıt başarılıysa e-posta, şehir, dil ve oluşturulma zamanını döndürür', async () => {
    const createdAt = new Date('2026-01-15T10:00:00.000Z');
    const { service } = setup(() => ({
      raw: [{ email: dto.email, city: 'Istanbul', locale: 'tr', created_at: createdAt }],
    }));

    await expect(service.join(dto)).resolves.toEqual({
      email: dto.email,
      city: 'Istanbul',
      locale: 'tr',
      createdAt,
    });
  });

  it('boş şehir alanını NULL olarak saklar', async () => {
    const { service, orm } = setup(() => ({
      raw: [{ email: dto.email, city: null, locale: null, created_at: new Date(0) }],
    }));

    await service.join({ ...dto, city: '', locale: undefined });

    expect(orm.find('execute', 'WaitlistEntry')?.values).toEqual({
      email: dto.email,
      city: null,
      locale: null,
      consent: true,
    });
  });
});
