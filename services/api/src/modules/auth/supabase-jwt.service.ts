import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  JWTPayload,
  JWTVerifyGetKey,
} from 'jose';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

/** Asymmetric algorithms Supabase signs with when JWT signing keys are in use. */
const ASYMMETRIC_ALGORITHMS = ['RS256', 'ES256', 'EdDSA'];

export type JwtStrategy = 'hs256' | 'jwks';

/**
 * Picks the verification strategy from the token's `alg` header.
 * HS256 is only ever checked against SUPABASE_JWT_SECRET and asymmetric
 * algorithms only against the JWKS, so a token cannot switch key types
 * (no RS256/HS256 confusion).
 */
export function jwtStrategyFor(alg: string | undefined): JwtStrategy | null {
  if (alg === 'HS256') return 'hs256';
  if (alg && ASYMMETRIC_ALGORITHMS.includes(alg)) return 'jwks';
  return null;
}

/**
 * Verifies Supabase-issued access tokens.
 * - Asymmetric tokens (cloud projects with signing keys): project JWKS at
 *   `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`; keys rotate on Supabase's side.
 * - HS256 tokens (legacy projects, local `supabase start`): SUPABASE_JWT_SECRET.
 *   Rejected when that secret is not configured.
 */
@Injectable()
export class SupabaseJwtService {
  private jwks: JWTVerifyGetKey | null = null;
  private jwksUrl: string | null = null;

  async verify(token: string): Promise<AuthenticatedUser> {
    let alg: string | undefined;
    try {
      alg = decodeProtectedHeader(token).alg;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    const audience = process.env.SUPABASE_JWT_AUD ?? 'authenticated';
    const strategy = jwtStrategyFor(alg);
    // Tokens must come from this project's auth server (`iss`), not merely carry a valid signature.
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const issuer = supabaseUrl ? `${supabaseUrl}/auth/v1` : undefined;

    let payload: JWTPayload;
    if (strategy === 'hs256') {
      const secret = process.env.SUPABASE_JWT_SECRET;
      if (!secret) {
        throw new UnauthorizedException('HS256 tokens are not accepted by this server.');
      }
      payload = await this.verifyWith(token, new TextEncoder().encode(secret), ['HS256'], audience, issuer);
    } else if (strategy === 'jwks') {
      if (!supabaseUrl) {
        throw new UnauthorizedException('Supabase auth is not configured on this server.');
      }
      payload = await this.verifyWith(
        token,
        this.getJwks(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
        ASYMMETRIC_ALGORITHMS,
        audience,
        issuer,
      );
    } else {
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    return this.toAuthenticatedUser(payload);
  }

  /** Separate method so tests can substitute a local key set. */
  protected getJwks(url: string): JWTVerifyGetKey {
    if (!this.jwks || this.jwksUrl !== url) {
      this.jwks = createRemoteJWKSet(new URL(url));
      this.jwksUrl = url;
    }
    return this.jwks;
  }

  private async verifyWith(
    token: string,
    key: Uint8Array | JWTVerifyGetKey,
    algorithms: string[],
    audience: string,
    issuer: string | undefined,
  ): Promise<JWTPayload> {
    try {
      const { payload } =
        key instanceof Uint8Array
          ? await jwtVerify(token, key, { algorithms, audience, issuer })
          : await jwtVerify(token, key, { algorithms, audience, issuer });
      return payload;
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
