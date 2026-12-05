import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/**
 * The few database operations that have no ORM equivalent. Everything runs on the
 * TypeORM DataSource's pool (there is no second connection pool in the app); all
 * regular data access goes through repositories / query builders in the modules.
 */
@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    // Raw SQL (allowed): server version banner logged once at startup.
    const rows = (await this.dataSource.query('SELECT version() AS version')) as Array<{ version: string }>;
    this.logger.log(`PostgreSQL connected: ${rows[0]?.version ?? 'unknown'}`);
  }

  /** Health-check round trip to the database. */
  async ping(): Promise<void> {
    // Raw SQL (allowed): health-check DB ping.
    await this.dataSource.query('SELECT 1');
  }

  /**
   * Runs `fn` only if the session-level advisory lock `key` is free (several API
   * instances / the purge CLI may run the same job). The lock lives on one
   * dedicated connection (QueryRunner) and is released when `fn` ends. Returns
   * null when the lock is held elsewhere.
   */
  async withAdvisoryLock<T>(key: number, fn: () => Promise<T>): Promise<{ result: T } | null> {
    const runner = this.dataSource.createQueryRunner();
    try {
      // Raw SQL (allowed): PostgreSQL advisory lock, no ORM equivalent.
      const rows = (await runner.query('SELECT pg_try_advisory_lock($1) AS locked', [key])) as Array<{
        locked: boolean;
      }>;
      if (!rows[0]?.locked) return null;
      try {
        return { result: await fn() };
      } finally {
        // Raw SQL (allowed): releases the advisory lock taken above on the same connection.
        await runner.query('SELECT pg_advisory_unlock($1)', [key]);
      }
    } finally {
      await runner.release();
    }
  }
}
