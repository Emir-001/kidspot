import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { isDevAuthBypassEnabled, JwtAuthGuard } from './jwt-auth.guard';

/**
 * For public routes that behave differently for a signed-in caller. Without
 * credentials the request stays anonymous (`request.user` undefined); with a
 * bearer token (or the dev header, when the bypass is on) it is verified by
 * JwtAuthGuard, so a bad or expired token is still a 401 rather than a
 * silent downgrade.
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtGuard: JwtAuthGuard) {}

  canActivate(context: ExecutionContext): Promise<boolean> | boolean {
    const { headers } = context.switchToHttp().getRequest<Request>();
    const hasBearer = headers.authorization?.startsWith('Bearer ') === true;
    const hasDevHeader =
      isDevAuthBypassEnabled(process.env) && typeof headers['x-dev-user-id'] === 'string';
    return hasBearer || hasDevHeader ? this.jwtGuard.canActivate(context) : true;
  }
}
