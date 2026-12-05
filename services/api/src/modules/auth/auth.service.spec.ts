import { HttpException } from '@nestjs/common';
import { createOrm, type OrmCall } from '../../../test/orm-mock';
import { AuthService } from './auth.service';
import type { AuthSyncDto } from './dto/auth-sync.dto';
import type { SupabaseAdminService } from './supabase-admin.service';

const authUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };
const currentYear = new Date().getUTCFullYear();

function dto(birthYear: number, extra: Partial<AuthSyncDto> = {}): AuthSyncDto {
  return { birthYear, acceptTerms: true, acceptPrivacy: true, policyVersion: '2026-11-01', ...extra };
}

/**
 * `existing`: the users row found after an ignored insert (undefined = the insert went through,
 * null = no row with this id, i.e. the conflict was on the email).
 */
function setup(existing?: Record<string, unknown> | null) {
  const orm = createOrm((q: OrmCall) => {
    if (q.entity === 'User' && q.kind === 'insert') {
      return { raw: existing === undefined ? [{ id: authUser.id }] : [], identifiers: [] };
    }
    if (q.entity === 'User' && q.op === 'getOne') return existing ?? null;
    if (q.entity === 'User' && q.op === 'findOneByOrFail') {
      return { id: authUser.id, email: authUser.email, ageVerified: true };
    }
  });
  const admin = { deleteAuthUser: jest.fn().mockResolvedValue(true) };
  const service = new AuthService(orm.dataSource, admin as unknown as SupabaseAdminService);
  const transaction = (orm.dataSource as { transaction: jest.Mock }).transaction;
  const consents = () => (orm.find('insert', 'ConsentRecord')?.args[0] ?? []) as Array<Record<string, unknown>>;
  return { service, orm, admin, transaction, consents };
}

async function rejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected rejection');
}

describe('AuthService.sync age gate', () => {
  it.each([17, 18])(
    'yıl farkı %i: 403 age_restricted (kesin 18+ değil), profil ve auth kullanıcısı silinir, upsert yok',
    async (yearsAgo) => {
      const { service, orm, admin, transaction } = setup();

      const error = await rejection(service.sync(authUser, dto(currentYear - yearsAgo)));

      expect(error.getStatus()).toBe(403);
      expect(error.getResponse()).toMatchObject({ code: 'age_restricted' });
      expect((error.getResponse() as { message: string }).message).toContain('sign up again');
      expect(orm.find('delete', 'User')?.args).toEqual([{ id: authUser.id }]);
      expect(admin.deleteAuthUser).toHaveBeenCalledWith(authUser.id);
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('yıl farkı 19 (kesin 18+): profil upsert edilir, terms + privacy onayları ip/ua/policy ile kaydedilir', async () => {
    const { service, admin, consents } = setup();

    const result = await service.sync(authUser, dto(currentYear - 19), {
      ip: '::ffff:127.0.0.1',
      userAgent: 'jest',
    });

    expect(result.onboarded).toBe(true);
    expect(admin.deleteAuthUser).not.toHaveBeenCalled();
    const audit = { userId: authUser.id, policyVersion: '2026-11-01', ipAddress: '::ffff:127.0.0.1', userAgent: 'jest' };
    expect(consents()).toEqual([
      { ...audit, consentType: 'terms', granted: true },
      { ...audit, consentType: 'privacy', granted: true },
    ]);
  });

  it('marketingOptIn verilirse (false dahil) marketing onayı da kaydedilir; geçersiz IP null olur', async () => {
    const { service, consents } = setup();

    await service.sync(authUser, dto(currentYear - 30, { marketingOptIn: false }), { ip: 'garbage' });

    expect(consents()).toHaveLength(3);
    expect(consents()[2]).toEqual({
      userId: authUser.id,
      consentType: 'marketing',
      granted: false,
      policyVersion: '2026-11-01',
      ipAddress: null,
      userAgent: null,
    });
  });

  it('gelecekteki doğum yılı 400 invalid_birth_year', async () => {
    const { service, orm } = setup();
    const error = await rejection(service.sync(authUser, dto(currentYear + 1)));
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({ code: 'invalid_birth_year' });
    expect(orm.calls).toHaveLength(0);
  });
});

describe('AuthService.sync upsert', () => {
  it('yeni profil ON CONFLICT DO NOTHING ile eklenir; locale verilmezse en', async () => {
    const { service, orm } = setup();

    await service.sync(authUser, dto(currentYear - 30));

    const insert = orm.calls.find((c) => c.entity === 'User' && c.kind === 'insert');
    expect(insert?.chain.map((c) => c.method)).toContain('orIgnore');
    expect(insert?.values).toMatchObject({ id: authUser.id, email: authUser.email, locale: 'en', ageVerified: true });
    expect(orm.find('update', 'User')).toBeUndefined();
  });

  it('mevcut profil kilitlenip (FOR UPDATE) güncellenir; verilmeyen ad/dil korunur', async () => {
    const { service, orm } = setup({ id: authUser.id, displayName: 'Ayşe', locale: 'tr', deletedAt: null });

    await service.sync(authUser, dto(currentYear - 30));

    expect(orm.find('getOne', 'User')?.lock).toBe('pessimistic_write');
    const update = orm.find('update', 'User');
    expect(update?.args[0]).toEqual({ id: authUser.id });
    expect(update?.args[1]).toMatchObject({ displayName: 'Ayşe', locale: 'tr', ageVerified: true });
  });

  it('silinmiş (soft-deleted) profil güncellenmez: 410 account_deleted, onay yazılmaz', async () => {
    const { service, orm, consents } = setup({ id: authUser.id, deletedAt: new Date() });

    const error = await rejection(service.sync(authUser, dto(currentYear - 30)));

    expect(error.getStatus()).toBe(410);
    expect(error.getResponse()).toMatchObject({ code: 'account_deleted' });
    expect(orm.find('update', 'User')).toBeUndefined();
    expect(consents()).toHaveLength(0);
  });

  it('e-posta başka profilde (çakışma id üzerinde değil): 409 email_in_use', async () => {
    const { service } = setup(null);
    const error = await rejection(service.sync(authUser, dto(currentYear - 30)));
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'email_in_use' });
  });

  it('güncellemede unique ihlali (23505) 409 email_in_use olur', async () => {
    const { service, orm } = setup({ id: authUser.id, displayName: null, locale: 'en', deletedAt: null });
    (orm.txManager.update as jest.Mock).mockRejectedValueOnce(
      Object.assign(new Error('duplicate key'), { code: '23505' }),
    );
    const error = await rejection(service.sync(authUser, dto(currentYear - 30)));
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ code: 'email_in_use' });
  });
});
