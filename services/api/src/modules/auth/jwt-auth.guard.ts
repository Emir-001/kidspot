import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { SupabaseJwtService } from './supabase-jwt.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly supabaseJwt: SupabaseJwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();

    // Development shortcut — opt-in through env, never available in production.
    if (process.env.NODE_ENV !== 'production' && process.env.DEV_AUTH_BYPASS === 'true') {
      const devUserId = request.headers['x-dev-user-id'];
      if (typeof devUserId === 'string' && devUserId.length > 0) {
        request.user = {
          id: devUserId,
          email: typeof request.headers['x-dev-email'] === 'string'
            ? request.headers['x-dev-email']
            : `${devUserId}@dev.local`,
        };
        return true;
      }
    }

    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token.');
    }

    request.user = await this.supabaseJwt.verify(header.slice('Bearer '.length).trim());
    return true;
  }
}
