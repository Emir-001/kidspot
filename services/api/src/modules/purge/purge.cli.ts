/**
 * Runs the 30-day purge once:
 *
 *   npm run purge:deletions --workspace @kidspot/api
 *
 * Needs DATABASE_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from the
 * environment or services/api/.env). Exit code 1 when any request is still
 * incomplete (it is retried on the next run).
 */
import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DatabaseModule } from '../../database/database.module';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { PurgeService } from './purge.service';

loadEnv();

@Module({
  imports: [DatabaseModule],
  providers: [SupabaseAdminService, PurgeService],
})
class PurgeCliModule {}

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(PurgeCliModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    const summary = await app.get(PurgeService).run();
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(summary));
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
