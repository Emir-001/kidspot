/**
 * Minimal, dependency-free migration runner.
 *
 *   npm run db:migrate            # apply all pending
 *   npm run db:migrate -- down    # revert the last applied migration (if a .down.sql exists)
 *
 * Files are applied in lexical order inside a transaction and recorded in
 * `schema_migrations`, so re-running is safe.
 *
 * Raw SQL (allowed): migration runner. The SQL migration files are the source of
 * truth for the schema (TypeORM `synchronize`/migrations are off), so this script
 * talks to PostgreSQL with a plain `pg` client; it is not part of the running API.
 */
import { config as loadEnv } from 'dotenv';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { databaseSslConfig } from './ssl';

loadEnv();

const MIGRATIONS_DIR = join(__dirname, 'migrations');

async function ensureMigrationsTable(client: Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

async function appliedMigrations(client: Client): Promise<Set<string>> {
  const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
  return new Set(rows.map((row) => row.name));
}

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql') && !file.endsWith('.down.sql'))
    .sort();
}

async function up(client: Client): Promise<void> {
  await ensureMigrationsTable(client);
  const applied = await appliedMigrations(client);
  const pending = migrationFiles().filter((file) => !applied.has(file));

  if (pending.length === 0) {
    console.log('No pending migrations.');
    return;
  }

  for (const file of pending) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    console.log(`Applying ${file} ...`);
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`  ✔ ${file}`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(`  ✘ ${file} failed — rolled back.`);
      throw error;
    }
  }
}

async function down(client: Client): Promise<void> {
  await ensureMigrationsTable(client);
  const { rows } = await client.query<{ name: string }>(
    'SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1',
  );
  const last = rows[0]?.name;
  if (!last) {
    console.log('Nothing to revert.');
    return;
  }

  const downFile = join(MIGRATIONS_DIR, last.replace(/\.sql$/, '.down.sql'));
  let sql: string;
  try {
    sql = readFileSync(downFile, 'utf8');
  } catch {
    throw new Error(`No down migration for ${last} (expected ${downFile}).`);
  }

  console.log(`Reverting ${last} ...`);
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query('DELETE FROM schema_migrations WHERE name = $1', [last]);
    await client.query('COMMIT');
    console.log(`  ✔ reverted ${last}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Copy services/api/.env.example to .env');
  }

  const client = new Client({ connectionString, ssl: databaseSslConfig(process.env) });
  await client.connect();
  try {
    const direction = process.argv[2] ?? 'up';
    if (direction === 'down') {
      await down(client);
    } else {
      await up(client);
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
