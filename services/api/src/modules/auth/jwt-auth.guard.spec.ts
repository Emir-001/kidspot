import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { isDevAuthBypassEnabled, JwtAuthGuard, warnIfDevAuthBypass } from './jwt-auth.guard';
import type { SupabaseJwtService } from './supabase-jwt.service';

const DEV_USER_ID = '0c9f4a7e-1b2d-4e3f-9a8b-7c6d5e4f3a2b';

interface FakeRequest {
  headers: Record<string, string | undefined>;
  user?: AuthenticatedUser;
}

function contextFor(request: FakeRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard dev bypass', () => {
  const originalEnv = process.env;
  let verify: jest.Mock;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test', DEV_AUTH_BYPASS: 'true' };
    verify = jest.fn();
    guard = new JwtAuthGuard({ verify } as unknown as SupabaseJwtService);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('UUID olmayan x-dev-user-id değeri 401 ile reddedilir', async () => {
    const request: FakeRequest = { headers: { 'x-dev-user-id': 'not-a-uuid' } };

    const result = guard.canActivate(contextFor(request));

    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(result).rejects.toMatchObject({ message: 'x-dev-user-id must be a UUID.' });
    expect(request.user).toBeUndefined();
    expect(verify).not.toHaveBeenCalled();
  });

  it('kısa, UUID olmayan bir x-dev-user-id değeri de 401 ile reddedilir', async () => {
    const request: FakeRequest = { headers: { 'x-dev-user-id': '12345' } };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('geçerli UUID ile isteği doğrulamadan geçirir ve kullanıcıyı ekler', async () => {
    const request: FakeRequest = { headers: { 'x-dev-user-id': DEV_USER_ID } };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);

    expect(request.user).toEqual({ id: DEV_USER_ID, email: `${DEV_USER_ID}@dev.local` });
    expect(verify).not.toHaveBeenCalled();
  });

  it('production ortamında x-dev-user-id yok sayılır ve 401 döner', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'production', DEV_AUTH_BYPASS: 'true' };
    const request: FakeRequest = { headers: { 'x-dev-user-id': DEV_USER_ID } };

    await expect(guard.canActivate(contextFor(request))).rejects.toThrow('Missing bearer token.');
    expect(request.user).toBeUndefined();
  });

  it.each([undefined, 'staging', 'production', ''])(
    'NODE_ENV=%p iken bypass kapalıdır (yalnızca development/test açar)',
    async (nodeEnv) => {
      process.env = { ...originalEnv, DEV_AUTH_BYPASS: 'true' };
      if (nodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = nodeEnv;
      const request: FakeRequest = { headers: { 'x-dev-user-id': DEV_USER_ID } };

      await expect(guard.canActivate(contextFor(request))).rejects.toThrow('Missing bearer token.');
      expect(request.user).toBeUndefined();
    },
  );

  it('NODE_ENV=development iken bypass çalışır', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'development', DEV_AUTH_BYPASS: 'true' };
    const request: FakeRequest = { headers: { 'x-dev-user-id': DEV_USER_ID } };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
  });

  it('DEV_AUTH_BYPASS kapalıyken x-dev-user-id yok sayılır', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'test', DEV_AUTH_BYPASS: 'false' };
    const request: FakeRequest = { headers: { 'x-dev-user-id': DEV_USER_ID } };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('JwtAuthGuard bearer token', () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = originalEnv;
  });

  it('dev bypass açıkken bile Bearer token varsa token doğrulanır', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'test', DEV_AUTH_BYPASS: 'true' };
    const verified: AuthenticatedUser = { id: '22222222-3333-4444-8555-666666666666', email: 'a@b.co' };
    const verify = jest.fn().mockResolvedValue(verified);
    const guard = new JwtAuthGuard({ verify } as unknown as SupabaseJwtService);
    const request: FakeRequest = {
      headers: { authorization: 'Bearer token-123', 'x-dev-user-id': DEV_USER_ID },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);

    expect(verify).toHaveBeenCalledWith('token-123');
    expect(request.user).toEqual(verified);
  });

  it('geçersiz Bearer token dev header ile kurtarılmaz', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'test', DEV_AUTH_BYPASS: 'true' };
    const verify = jest.fn().mockRejectedValue(new UnauthorizedException('Invalid or expired access token.'));
    const guard = new JwtAuthGuard({ verify } as unknown as SupabaseJwtService);
    const request: FakeRequest = {
      headers: { authorization: 'Bearer bad', 'x-dev-user-id': DEV_USER_ID },
    };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(UnauthorizedException);
    expect(request.user).toBeUndefined();
  });
});

describe('isDevAuthBypassEnabled', () => {
  it('yalnızca DEV_AUTH_BYPASS=true VE development/test iken true', () => {
    expect(isDevAuthBypassEnabled({ NODE_ENV: 'development', DEV_AUTH_BYPASS: 'true' })).toBe(true);
    expect(isDevAuthBypassEnabled({ NODE_ENV: 'test', DEV_AUTH_BYPASS: 'true' })).toBe(true);
    expect(isDevAuthBypassEnabled({ DEV_AUTH_BYPASS: 'true' })).toBe(false);
    expect(isDevAuthBypassEnabled({ NODE_ENV: 'production', DEV_AUTH_BYPASS: 'true' })).toBe(false);
    expect(isDevAuthBypassEnabled({ NODE_ENV: 'development', DEV_AUTH_BYPASS: 'TRUE' })).toBe(false);
    expect(isDevAuthBypassEnabled({ NODE_ENV: 'development' })).toBe(false);
  });
});

describe('warnIfDevAuthBypass', () => {
  it('bypass açıkken başlangıçta uyarı basar', () => {
    const logger = { warn: jest.fn() };
    expect(warnIfDevAuthBypass({ NODE_ENV: 'development', DEV_AUTH_BYPASS: 'true' }, logger)).toBe(true);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('DEV_AUTH_BYPASS'));
  });

  it('bypass kapalıyken (ör. NODE_ENV tanımsız) uyarı basmaz', () => {
    const logger = { warn: jest.fn() };
    expect(warnIfDevAuthBypass({ DEV_AUTH_BYPASS: 'true' }, logger)).toBe(false);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
