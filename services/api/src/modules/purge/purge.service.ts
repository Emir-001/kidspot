import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, Not } from 'typeorm';
import { DatabaseService } from '../../database/database.service';
import { DeletionRequest, User } from '../../database/entities';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { REVIEW_PHOTO_BUCKET } from '../uploads/review-photo-url';

/** Arbitrary constant shared by every instance / the CLI: only one purge run at a time. */
export const PURGE_ADVISORY_LOCK_KEY = 726_001_001;

/** Requests handled per run; the rest wait for the next run. */
const BATCH_SIZE = 100;

export interface PurgeSummary {
  /** false: another instance holds the advisory lock, nothing was done. */
  locked: boolean;
  due: number;
  purged: number;
  failed: number;
}

/**
 * PURGE_JOB_ENABLED=true|false decides; unset means on in production, off elsewhere
 * (a dev machine must not hard-delete accounts just because the API is running).
 */
export function purgeJobEnabled(env: Record<string, string | undefined>): boolean {
  const flag = env.PURGE_JOB_ENABLED?.trim();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return env.NODE_ENV === 'production';
}

/**
 * GDPR/KVKK Art. 17 purge: for every `deletion_requests` row that is due
 * (`scheduled_for <= now()`, `processed_at IS NULL`) it removes, in this order,
 * the user's review-photos folder, the Supabase auth user and finally the
 * `users` row (hard delete; reviews, votes, consents and photo rows cascade,
 * reports/venues/audit rows keep a NULL reference).
 *
 * The `users` row is only deleted after storage and auth succeeded, so a
 * request that fails half-way stays unprocessed (`attempts`/`last_error`
 * recorded) and is retried by the next run; every step is idempotent. The
 * request row itself is kept as the audit record (migration 013).
 */
@Injectable()
export class PurgeService {
  private readonly logger = new Logger(PurgeService.name);

  constructor(
    private readonly db: DatabaseService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  async run(): Promise<PurgeSummary> {
    const locked = await this.db.withAdvisoryLock(PURGE_ADVISORY_LOCK_KEY, () => this.runLocked());
    if (!locked) {
      this.logger.log('Another purge run holds the advisory lock; skipping.');
      return { locked: false, due: 0, purged: 0, failed: 0 };
    }
    return locked.result;
  }

  private async runLocked(): Promise<PurgeSummary> {
    const rows = await this.dataSource
      .getRepository(DeletionRequest)
      .createQueryBuilder('d')
      .select(['d.id', 'd.userId'])
      .where('d.processedAt IS NULL')
      .andWhere('d.scheduledFor <= now()')
      .orderBy('d.scheduledFor', 'ASC')
      .limit(BATCH_SIZE)
      .getMany();

    let purged = 0;
    let failed = 0;
    for (const request of rows) {
      if (await this.purgeOne(request.id, request.userId)) purged += 1;
      else failed += 1;
    }
    this.logger.log(`Purge finished: due=${rows.length} purged=${purged} failed=${failed}`);
    return { locked: true, due: rows.length, purged, failed };
  }

  private async purgeOne(requestId: string, userId: string): Promise<boolean> {
    try {
      const profile = await this.dataSource
        .getRepository(User)
        .findOne({ select: { id: true, deletedAt: true }, where: { id: userId } });
      // Safety net: only accounts the user actually asked to delete (soft-deleted) are purged.
      if (profile && profile.deletedAt === null) {
        return await this.recordFailure(requestId, userId, 'user is not soft-deleted; skipped');
      }

      const photosGone = await this.supabaseAdmin.deleteUserFolder(REVIEW_PHOTO_BUCKET, userId);
      const authGone = await this.supabaseAdmin.deleteAuthUser(userId);
      if (!photosGone || !authGone) {
        const failedSteps = [!photosGone && 'storage', !authGone && 'auth user']
          .filter(Boolean)
          .join(' + ');
        return await this.recordFailure(requestId, userId, `${failedSteps} deletion failed`);
      }

      await this.dataSource.transaction(async (manager) => {
        await manager.delete(User, { id: userId, deletedAt: Not(IsNull()) });
        // attempts = attempts + 1 is computed by the database (atomic, no read-modify-write).
        await manager.update(
          DeletionRequest,
          { id: requestId },
          {
            processedAt: () => 'now()',
            attempts: () => 'attempts + 1',
            lastAttemptAt: () => 'now()',
            lastError: null,
          },
        );
      });
      this.logger.log(`Purged user ${userId} (request ${requestId}).`);
      return true;
    } catch (error) {
      return this.recordFailure(
        requestId,
        userId,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  /** Always returns false (the request stays pending and is retried next run). */
  private async recordFailure(requestId: string, userId: string, message: string): Promise<false> {
    this.logger.warn(`Purge of user ${userId} (request ${requestId}) incomplete: ${message}`);
    try {
      await this.dataSource.getRepository(DeletionRequest).update(
        { id: requestId },
        { attempts: () => 'attempts + 1', lastAttemptAt: () => 'now()', lastError: message.slice(0, 500) },
      );
    } catch (error) {
      this.logger.error(
        `Could not record purge failure for request ${requestId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    return false;
  }
}
