import { readFileSync } from 'node:fs';
import type { ConnectionOptions } from 'node:tls';

type Env = Record<string, string | undefined>;

/**
 * TLS options for the pg pool, from env:
 * - DATABASE_SSL=true turns TLS on.
 * - DATABASE_SSL_REJECT_UNAUTHORIZED (default true) — set `false` only for
 *   local/self-signed databases; it disables certificate verification.
 * - DATABASE_SSL_CA — CA certificate as PEM text (`\n` escapes allowed) or a file path.
 */
export function databaseSslConfig(
  env: Env,
  readFile: (path: string) => string = (path) => readFileSync(path, 'utf8'),
): ConnectionOptions | undefined {
  if (env.DATABASE_SSL !== 'true') return undefined;

  const config: ConnectionOptions = {
    rejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
  };
  const ca = env.DATABASE_SSL_CA?.trim();
  if (ca) {
    config.ca = ca.includes('BEGIN CERTIFICATE') ? ca.replace(/\\n/g, '\n') : readFile(ca);
  }
  return config;
}
