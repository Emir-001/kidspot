import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { JwtAuthGuard } from './jwt-auth.guard';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function contextFor(headers: Record<string, string>): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => ({ headers }) }) } as unknown as ExecutionContext;
}

describe('OptionalJwtAuthGuard', () => {
  const originalEnv = process.env;
  let canActivate: jest.Mock;
  let guard: OptionalJwtAuthGuard;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test', DEV_AUTH_BYPASS: 'false' };
    canActivate = jest.fn().mockResolvedValue(true);
    guard = new OptionalJwtAuthGuard({ canActivate } as unknown as JwtAuthGuard);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('kimlik bilgisi yoksa isteği anonim geçirir', async () => {
    await expect(guard.canActivate(contextFor({}))).toBe(true);
    expect(canActivate).not.toHaveBeenCalled();
  });

  it('Bearer token varsa JwtAuthGuard ile doğrular', async () => {
    const context = contextFor({ authorization: 'Bearer abc' });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(canActivate).toHaveBeenCalledWith(context);
  });

  it('geçersiz token anonime düşürülmez, 401 yayılır', async () => {
    canActivate.mockRejectedValue(new UnauthorizedException());
    await expect(guard.canActivate(contextFor({ authorization: 'Bearer bad' }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('bypass kapalıyken x-dev-user-id yok sayılır (anonim)', async () => {
    await expect(guard.canActivate(contextFor({ 'x-dev-user-id': 'x' }))).toBe(true);
    expect(canActivate).not.toHaveBeenCalled();
  });

  it('bypass açıkken x-dev-user-id JwtAuthGuard’a devredilir', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'test', DEV_AUTH_BYPASS: 'true' };
    await guard.canActivate(contextFor({ 'x-dev-user-id': 'x' }));
    expect(canActivate).toHaveBeenCalled();
  });
});
