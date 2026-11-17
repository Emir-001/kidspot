import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { SupabaseJwtService } from './supabase-jwt.service';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The x-dev-user-id shortcut is on only when explicitly requested AND the app
 * runs as development/test. An unset or unknown NODE_ENV (a forgotten variable
 * in production) leaves it off.
 */
export function isDevAuthBypassEnabled(env: Record<string, string | undefined>): boolean {
  return (
    env.DEV_AUTH_BYPASS === 'true' && (env.NODE_ENV === 'development' || env.NODE_ENV === 'test')
  );
}

/** Logs a loud warning at startup when the dev bypass is active. Returns whether it was. */
export function warnIfDevAuthBypass(
  env: Record<string, string | undefined>,
  logger: { warn(message: string): void },
): boolean {
  if (!isDevAuthBypassEnabled(env)) return false;
  logger.warn(
    'DEV_AUTH_BYPASS is ON: any request can impersonate a user via the x-dev-user-id header. Development only.',
  );
  return true;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly supabaseJwt: SupabaseJwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const header = request.headers.authorization;

    // A bearer token is always verified, even when the dev bypass is enabled.
    if (header?.startsWith('Bearer ')) {
      request.user = await this.supabaseJwt.verify(header.slice('Bearer '.length).trim());
      return true;
    }

    // Development shortcut — opt-in through env, only in NODE_ENV development/test.
    if (isDevAuthBypassEnabled(process.env)) {
      const devUserId = request.headers['x-dev-user-id'];
      if (typeof devUserId === 'string' && devUserId.length > 0) {
        // users.id is a UUID column; reject early instead of failing in SQL with a 500.
        if (!UUID_PATTERN.test(devUserId)) {
          throw new UnauthorizedException('x-dev-user-id must be a UUID.');
        }
        request.user = {
          id: devUserId,
          email: typeof request.headers['x-dev-email'] === 'string'
            ? request.headers['x-dev-email']
            : `${devUserId}@dev.local`,
        };
        return true;
      }
    }

    throw new UnauthorizedException('Missing bearer token.');
  }
}
