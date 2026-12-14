import type { ExecutionContext } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { minutes, type ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Per-route overrides of the global limit (`RATE_LIMIT_*` env, default 120/min).
 * Counters are per client IP and per route, kept in memory (single instance).
 */
export const RATE_LIMITS = {
  /** Public, unauthenticated signup form. */
  waitlist: { default: { limit: 5, ttl: minutes(1) } },
  /** Writing reviews and filing reports. */
  reviewWrite: { default: { limit: 10, ttl: minutes(1) } },
} as const;

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Express reports IPv4 clients as '::ffff:1.2.3.4' on dual-stack sockets. */
function normalizeIp(ip: string): string {
  return ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
}

/** Shortest `INTERNAL_API_KEY` that enables the header bypass. */
const MIN_INTERNAL_KEY_LENGTH = 32;

/** Header carrying `INTERNAL_API_KEY` on server-to-server calls from the web app. */
export const INTERNAL_API_KEY_HEADER = 'x-internal-api-key';

/** Constant-time comparison; a length mismatch is a plain `false`. */
function keyMatches(expected: Buffer, provided: unknown): boolean {
  if (typeof provided !== 'string') return false;
  const actual = Buffer.from(provided);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Throttler options from env:
 * - `RATE_LIMIT_WINDOW_SECONDS` / `RATE_LIMIT_MAX_REQUESTS`: global limit,
 *   invalid or missing values fall back to 120 per 60 s.
 * - `RATE_LIMIT_SKIP_IPS`: comma-separated client IPs that are never throttled
 *   (e.g. the web server doing SSR/static builds from a single IP).
 * - `INTERNAL_API_KEY`: shared secret (at least 32 characters). Requests whose
 *   `x-internal-api-key` header equals it are never throttled, so the web app's
 *   server-side rendering (Vercel, shifting egress IPs) is not limited. Unset,
 *   empty or shorter than 32 characters disables this bypass entirely.
 */
export function throttlerOptions(env: Record<string, string | undefined>) {
  const skipIps = new Set(
    (env.RATE_LIMIT_SKIP_IPS ?? '')
      .split(',')
      .map((ip) => normalizeIp(ip.trim()))
      .filter(Boolean),
  );
  const internalKey = env.INTERNAL_API_KEY ?? '';
  const internalKeyBuffer =
    internalKey.length >= MIN_INTERNAL_KEY_LENGTH ? Buffer.from(internalKey) : null;
  return {
    throttlers: [
      {
        ttl: positiveInt(env.RATE_LIMIT_WINDOW_SECONDS, 60) * 1000,
        limit: positiveInt(env.RATE_LIMIT_MAX_REQUESTS, 120),
      },
    ],
    skipIf: (context: ExecutionContext) => {
      const request = context
        .switchToHttp()
        .getRequest<{ ip?: string; headers?: Record<string, string | string[] | undefined> }>();
      if (internalKeyBuffer && keyMatches(internalKeyBuffer, request.headers?.[INTERNAL_API_KEY_HEADER])) {
        return true;
      }
      if (skipIps.size === 0) return false;
      return request.ip !== undefined && skipIps.has(normalizeIp(request.ip));
    },
  } satisfies ThrottlerModuleOptions;
}
