import { LOG_LEVELS } from '../observability/logging';

type Env = Record<string, string | undefined>;

/**
 * Express `trust proxy` value from TRUST_PROXY. Off by default: trusting
 * X-Forwarded-For without a proxy in front lets clients spoof their IP and
 * dodge rate limits. Accepts `false`, a hop count (`1`), `true`, or an
 * Express keyword / subnet list (`loopback`, `10.0.0.0/8`).
 */
export function parseTrustProxy(value: string | undefined): boolean | number | string {
  const trimmed = value?.trim() ?? '';
  if (trimmed === '' || trimmed === 'false') return false;
  if (trimmed === 'true') return true;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

/**
 * Checks the environment at startup. Returns human-readable problems (empty
 * when fine) so the caller can print them all at once and exit.
 */
export function validateEnv(env: Env): string[] {
  const errors: string[] = [];
  const present = (name: string) => !!env[name]?.trim();

  if (!present('DATABASE_URL')) {
    errors.push('DATABASE_URL is required (copy services/api/.env.example to .env).');
  }
  if (present('PORT') && !/^\d+$/.test(env.PORT as string)) {
    errors.push(`PORT must be a number, got "${env.PORT}".`);
  }
  const reject = env.DATABASE_SSL_REJECT_UNAUTHORIZED;
  if (present('DATABASE_SSL_REJECT_UNAUTHORIZED') && reject !== 'true' && reject !== 'false') {
    errors.push('DATABASE_SSL_REJECT_UNAUTHORIZED must be "true" or "false".');
  }

  const purge = env.PURGE_JOB_ENABLED;
  if (present('PURGE_JOB_ENABLED') && purge !== 'true' && purge !== 'false') {
    errors.push('PURGE_JOB_ENABLED must be "true" or "false".');
  }

  if (present('LOG_LEVEL') && !(LOG_LEVELS as readonly string[]).includes(env.LOG_LEVEL!.trim().toLowerCase())) {
    errors.push(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got "${env.LOG_LEVEL}".`);
  }
  if (present('SENTRY_DSN')) {
    try {
      new URL(env.SENTRY_DSN as string);
    } catch {
      errors.push('SENTRY_DSN is not a valid URL.');
    }
  }
  if (present('SENTRY_TRACES_SAMPLE_RATE')) {
    const rate = Number(env.SENTRY_TRACES_SAMPLE_RATE);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      errors.push(`SENTRY_TRACES_SAMPLE_RATE must be a number between 0 and 1, got "${env.SENTRY_TRACES_SAMPLE_RATE}".`);
    }
  }

  if (env.NODE_ENV === 'production') {
    if (env.DEV_AUTH_BYPASS === 'true') {
      errors.push('DEV_AUTH_BYPASS=true is not allowed when NODE_ENV=production.');
    }
    if (!present('SUPABASE_URL')) {
      errors.push('SUPABASE_URL is required in production.');
    }
    if (!present('SUPABASE_SERVICE_ROLE_KEY')) {
      errors.push('SUPABASE_SERVICE_ROLE_KEY is required in production.');
    }
  }

  return errors;
}
