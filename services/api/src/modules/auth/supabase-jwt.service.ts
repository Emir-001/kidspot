import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

/**
 * Verifies Supabase-issued access tokens against the project JWKS.
 * No shared secret is stored — keys rotate on Supabase's side.
 */
@Injectable()
export class SupabaseJwtService {
  private jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  async verify(token: string): Promise<AuthenticatedUser> {
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
    if (!supabaseUrl) {
      throw new UnauthorizedException('Supabase auth is not configured on this server.');
    }

    if (!this.jwks) {
      this.jwks = createRemoteJWKSet(
        new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
      );
    }

    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        audience: process.env.SUPABASE_JWT_AUD ?? 'authenticated',
      });
      return this.toAuthenticatedUser(payload);
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
  }

  private toAuthenticatedUser(payload: JWTPayload): AuthenticatedUser {
    if (!payload.sub) {
      throw new UnauthorizedException('Token is missing a subject.');
    }
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      role: typeof payload.role === 'string' ? payload.role : undefined,
    };
  }
}
