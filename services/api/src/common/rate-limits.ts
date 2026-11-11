import type { ExecutionContext } from '@nestjs/common';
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

/**
 * Throttler options from env:
 * - `RATE_LIMIT_WINDOW_SECONDS` / `RATE_LIMIT_MAX_REQUESTS`: global limit,
 *   invalid or missing values fall back to 120 per 60 s.
 * - `RATE_LIMIT_SKIP_IPS`: comma-separated client IPs that are never throttled
 *   (e.g. the web server doing SSR/static builds from a single IP).
 */
export function throttlerOptions(env: Record<string, string | undefined>) {
  const skipIps = new Set(
    (env.RATE_LIMIT_SKIP_IPS ?? '')
      .split(',')
      .map((ip) => normalizeIp(ip.trim()))
      .filter(Boolean),
  );
  return {
    throttlers: [
      {
        ttl: positiveInt(env.RATE_LIMIT_WINDOW_SECONDS, 60) * 1000,
        limit: positiveInt(env.RATE_LIMIT_MAX_REQUESTS, 120),
      },
    ],
    skipIf: (context: ExecutionContext) => {
      if (skipIps.size === 0) return false;
      const ip = context.switchToHttp().getRequest<{ ip?: string }>().ip;
      return ip !== undefined && skipIps.has(normalizeIp(ip));
    },
  } satisfies ThrottlerModuleOptions;
}
