import type { TlsOptions } from 'node:tls';
import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { ENTITIES } from './entities';
import { databaseSslConfig } from './ssl';

type Env = Record<string, string | undefined>;

/**
 * TypeORM DataSource options, built from the same env vars the pg pool used
 * before (DATABASE_URL, DATABASE_POOL_MAX, DATABASE_SSL*), so TLS and pooling
 * behave exactly as they did.
 *
 * The SQL files in ./migrations stay the single source of truth for the
 * schema: `synchronize` is off, TypeORM migrations are not used, and
 * `npm run db:check-entities` verifies that the entities match the migrated DB.
 */
export function buildDataSourceOptions(env: Env): PostgresConnectionOptions {
  const url = env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set. Copy services/api/.env.example to .env');
  }
  return {
    type: 'postgres',
    url,
    // Same object the pg pool received before; only the TS type differs (pg accepts tls.ConnectionOptions).
    ssl: databaseSslConfig(env) as TlsOptions | undefined,
    entities: ENTITIES,
    synchronize: false,
    migrationsRun: false,
    // Extensions (postgis, pgcrypto, citext, pg_trgm) are created by migration 001.
    installExtensions: false,
    // DB defaults use gen_random_uuid() (pgcrypto), not uuid-ossp.
    uuidExtension: 'pgcrypto',
    poolSize: Number(env.DATABASE_POOL_MAX ?? 10),
    connectTimeoutMS: 5_000,
    extra: { idleTimeoutMillis: 30_000 },
    logging: false,
  };
}
