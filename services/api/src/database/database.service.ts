import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { DataSource } from 'typeorm';
import { databaseSslConfig } from './ssl';

/**
 * Thin wrapper around a `pg` connection pool. Deliberately not an ORM:
 * every geo query in this product is PostGIS SQL, and keeping the layer thin
 * makes those queries explicit and reviewable.
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not set. Copy services/api/.env.example to .env');
    }

    this.pool = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      ssl: databaseSslConfig(process.env),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    this.pool.on('error', (error) => {
      this.logger.error('Unexpected PostgreSQL pool error', error.stack);
    });
  }

  async onModuleInit(): Promise<void> {
    const { rows } = await this.query<{ version: string }>('SELECT version() AS version');
    this.logger.log(`PostgreSQL connected: ${rows[0]?.version ?? 'unknown'}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  /** Health-check round trip to the database. */
  async ping(): Promise<void> {
    // Raw SQL (allowed): health-check DB ping.
    await this.dataSource.query('SELECT 1');
  }

  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  /** Runs `fn` inside a transaction, rolling back on any thrown error. */
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Runs `fn` only if the session-level advisory lock `key` is free (several API
   * instances / the purge CLI may run the same job). The lock lives on one
   * dedicated connection and is released when `fn` ends. Returns null when the
   * lock is held elsewhere.
   */
  async withAdvisoryLock<T>(key: number, fn: () => Promise<T>): Promise<{ result: T } | null> {
    const client = await this.pool.connect();
    try {
      const { rows } = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock($1) AS locked',
        [key],
      );
      if (!rows[0]?.locked) return null;
      try {
        return { result: await fn() };
      } finally {
        await client.query('SELECT pg_advisory_unlock($1)', [key]);
      }
    } finally {
      client.release();
    }
  }
}
