import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { UsersService } from '../users/users.service';
import { AdminGuard } from './admin.guard';

function context(user?: { id: string }): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardWith(profile: unknown) {
  const findProfile = jest.fn().mockResolvedValue(profile);
  return { guard: new AdminGuard({ findProfile } as unknown as UsersService), findProfile };
}

async function rejection(promise: Promise<unknown>): Promise<ForbiddenException> {
  try {
    await promise;
  } catch (error) {
    return error as ForbiddenException;
  }
  throw new Error('Expected the guard to reject');
}

describe('AdminGuard', () => {
  it('onboarded admin geçer', async () => {
    const { guard, findProfile } = guardWith({ role: 'admin', age_verified: true });
    await expect(guard.canActivate(context({ id: 'u1' }))).resolves.toBe(true);
    expect(findProfile).toHaveBeenCalledWith('u1');
  });

  it.each([
    ['parent', { role: 'parent', age_verified: true }],
    ['venue_owner', { role: 'venue_owner', age_verified: true }],
    ['onboarding tamamlanmamış admin', { role: 'admin', age_verified: false }],
    ['profili olmayan (silinmiş) kullanıcı', null],
  ])('%s → 403 admin_required', async (_label, profile) => {
    const { guard } = guardWith(profile);
    const error = await rejection(guard.canActivate(context({ id: 'u1' })));
    expect(error.getStatus()).toBe(403);
    expect(error.getResponse()).toMatchObject({ code: 'admin_required' });
  });

  it('request.user yoksa (JwtAuthGuard atlanmışsa) 403 döner ve DB sorgulanmaz', async () => {
    const { guard, findProfile } = guardWith({ role: 'admin', age_verified: true });
    const error = await rejection(guard.canActivate(context(undefined)));
    expect(error.getResponse()).toMatchObject({ code: 'admin_required' });
    expect(findProfile).not.toHaveBeenCalled();
  });
});
