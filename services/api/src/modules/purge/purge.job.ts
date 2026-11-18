import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { captureServerError } from '../../observability/sentry';
import { PurgeService, purgeJobEnabled } from './purge.service';

/** Daily purge of due deletion requests. Gated by PURGE_JOB_ENABLED (default: on in production only). */
@Injectable()
export class PurgeJob implements OnModuleInit {
  private readonly logger = new Logger(PurgeJob.name);

  constructor(private readonly purgeService: PurgeService) {}

  onModuleInit(): void {
    this.logger.log(
      purgeJobEnabled(process.env)
        ? 'Scheduled purge job is ON (daily 03:30).'
        : 'Scheduled purge job is OFF (set PURGE_JOB_ENABLED=true to enable).',
    );
  }

  @Cron('30 3 * * *')
  async handleCron(): Promise<void> {
    if (!purgeJobEnabled(process.env)) return;
    try {
      const summary = await this.purgeService.run();
      if (summary.failed > 0) {
        captureServerError(new Error(`Purge incomplete: ${summary.failed} of ${summary.due} request(s) failed`), {
          job: 'purge',
        });
      }
    } catch (error) {
      captureServerError(error, { job: 'purge' });
      // Never let an unhandled rejection from a timer take the API down.
      this.logger.error(
        `Purge run crashed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
