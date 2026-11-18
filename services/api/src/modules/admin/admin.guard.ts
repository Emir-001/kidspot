import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { UsersService } from '../users/users.service';

/**
 * Admin-only routes. Runs after JwtAuthGuard and reads the role from the
 * database (never from the token), so a role change takes effect on the next
 * request. The caller must also be onboarded (age gate passed) and not deleted.
 * Everything else is 403 `admin_required`.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly usersService: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    const profile = user ? await this.usersService.findProfile(user.id) : null;
    if (!profile || !profile.age_verified || profile.role !== 'admin') {
      throw new ForbiddenException({
        message: 'Administrator access required.',
        error: 'Forbidden',
        code: 'admin_required',
      });
    }
    return true;
  }
}
