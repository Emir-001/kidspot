/**
 * Verifies that the TypeORM entities describe the schema the SQL migrations
 * built, without changing anything:
 *
 *   npm run db:check-entities --workspace @kidspot/api
 *
 * Run it against a freshly migrated database. It asks TypeORM's schema builder
 * which statements `synchronize` WOULD run (`createSchemaBuilder().log()`), prints
 * them, and exits 1 if there is any. Zero pending queries = entities and
 * migrations agree on tables, columns, types, nullability, defaults, primary
 * keys, unique/check constraints, foreign keys (incl. ON DELETE) and indexes.
 */
import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './data-source';

loadEnv();

/**
 * Pending statements that are known and accepted. Each entry needs a reason;
 * keep this empty unless TypeORM genuinely cannot express a schema feature.
 */
const ALLOWED_QUERIES: Array<{ query: string; reason: string }> = [];

/**
 * TypeORM reads the expression of GENERATED columns from its own
 * `typeorm_metadata` table, which this schema (built by SQL migrations, not by
 * TypeORM) does not have. A session-local temp table is filled with the
 * expressions PostgreSQL actually stores (`pg_get_expr`), so the entity's
 * `asExpression` is compared with the real database definition. Nothing is
 * written to the database: the temp table disappears with the connection.
 */
async function exposeGeneratedColumnExpressions(dataSource: DataSource): Promise<void> {
  const runner = dataSource.createQueryRunner();
  try {
    // Raw SQL (allowed): schema tooling, reads the PostgreSQL catalog.
    await runner.query(`
      CREATE TEMP TABLE typeorm_metadata (
        "type" varchar NOT NULL, "database" varchar, "schema" varchar,
        "table" varchar, "name" varchar, "value" text
      )`);
    // Raw SQL (allowed): schema tooling, reads the PostgreSQL catalog.
    await runner.query(`
      INSERT INTO pg_temp.typeorm_metadata ("type", "database", "schema", "table", "name", "value")
      SELECT 'GENERATED_COLUMN', current_database(), n.nspname, c.relname, a.attname,
             pg_get_expr(d.adbin, d.adrelid)
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attgenerated = 's' AND n.nspname = current_schema()`);
  } finally {
    await runner.release();
  }
}

async function main(): Promise<void> {
  // One connection: the temp table above must be visible to the schema builder.
  const dataSource = new DataSource({ ...buildDataSourceOptions(process.env), poolSize: 1 });
  await dataSource.initialize();
  try {
    await exposeGeneratedColumnExpressions(dataSource);
    const sqlInMemory = await dataSource.driver.createSchemaBuilder().log();
    const pending = sqlInMemory.upQueries.map((q) => q.query.trim());
    const unexpected = pending.filter((query) => !ALLOWED_QUERIES.some((a) => a.query === query));

    for (const query of pending) {
      const allowed = ALLOWED_QUERIES.find((a) => a.query === query);
      console.log(allowed ? `  (allowed: ${allowed.reason}) ${query}` : `  ✘ ${query}`);
    }
    console.log(
      `Entities checked: ${dataSource.entityMetadatas.length}. ` +
        `Pending schema changes: ${unexpected.length}` +
        (pending.length > unexpected.length ? ` (+${pending.length - unexpected.length} allowed)` : ''),
    );
    if (unexpected.length > 0) {
      console.error('Entities and migrations disagree. Fix the entity (or the migration) above.');
      process.exitCode = 1;
    } else {
      console.log('✔ Entities match the migrated schema.');
    }
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
