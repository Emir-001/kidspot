import { HttpException } from '@nestjs/common';
import type { DatabaseService } from '../../database/database.service';
import { AuthService } from './auth.service';
import type { AuthSyncDto } from './dto/auth-sync.dto';
import type { SupabaseAdminService } from './supabase-admin.service';

const authUser = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };
const currentYear = new Date().getUTCFullYear();

function dto(birthYear: number, extra: Partial<AuthSyncDto> = {}): AuthSyncDto {
  return { birthYear, acceptTerms: true, acceptPrivacy: true, policyVersion: '2026-11-01', ...extra };
}

function setup() {
  const clientQuery = jest.fn(async (sql: string, _params?: unknown[]) =>
    sql.includes('INSERT INTO users')
      ? { rowCount: 1, rows: [{ id: authUser.id, email: authUser.email, age_verified: true }] }
      : { rowCount: 1, rows: [] },
  );
  const db = {
    query: jest.fn().mockResolvedValue({ rowCount: 0, rows: [] }),
    transaction: jest.fn(async (fn: (c: { query: jest.Mock }) => unknown) => fn({ query: clientQuery })),
  };
  const admin = { deleteAuthUser: jest.fn().mockResolvedValue(true) };
  const service = new AuthService(
    db as unknown as DatabaseService,
    admin as unknown as SupabaseAdminService,
  );
  return { service, db, admin, clientQuery };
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
      const { service, db, admin } = setup();

      const error = await rejection(service.sync(authUser, dto(currentYear - yearsAgo)));

      expect(error.getStatus()).toBe(403);
      expect(error.getResponse()).toMatchObject({ code: 'age_restricted' });
      expect((error.getResponse() as { message: string }).message).toContain('sign up again');
      expect(db.query).toHaveBeenCalledWith('DELETE FROM users WHERE id = $1', [authUser.id]);
      expect(admin.deleteAuthUser).toHaveBeenCalledWith(authUser.id);
      expect(db.transaction).not.toHaveBeenCalled();
    },
  );

  it('yıl farkı 19 (kesin 18+): profil upsert edilir, terms + privacy onayları ip/ua/policy ile kaydedilir', async () => {
    const { service, admin, clientQuery } = setup();

    const result = await service.sync(authUser, dto(currentYear - 19), {
      ip: '::ffff:127.0.0.1',
      userAgent: 'jest',
    });

    expect(result.onboarded).toBe(true);
    expect(admin.deleteAuthUser).not.toHaveBeenCalled();
    const consentCalls = clientQuery.mock.calls.filter(([sql]) => String(sql).includes('consent_records'));
    expect(consentCalls.map(([, params]) => params)).toEqual([
      [authUser.id, 'terms', true, '2026-11-01', '::ffff:127.0.0.1', 'jest'],
      [authUser.id, 'privacy', true, '2026-11-01', '::ffff:127.0.0.1', 'jest'],
    ]);
  });

  it('marketingOptIn verilirse (false dahil) marketing onayı da kaydedilir; geçersiz IP null olur', async () => {
    const { service, clientQuery } = setup();

    await service.sync(authUser, dto(currentYear - 30, { marketingOptIn: false }), { ip: 'garbage' });

    const consentParams = clientQuery.mock.calls
      .filter(([sql]) => String(sql).includes('consent_records'))
      .map(([, params]) => params);
    expect(consentParams).toHaveLength(3);
    expect(consentParams[2]).toEqual([authUser.id, 'marketing', false, '2026-11-01', null, null]);
  });

  it('gelecekteki doğum yılı 400 invalid_birth_year', async () => {
    const { service, db } = setup();
    const error = await rejection(service.sync(authUser, dto(currentYear + 1)));
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({ code: 'invalid_birth_year' });
    expect(db.query).not.toHaveBeenCalled();
  });
});
