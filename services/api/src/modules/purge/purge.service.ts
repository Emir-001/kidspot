import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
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
    const { rows } = await this.db.query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM deletion_requests
       WHERE processed_at IS NULL AND scheduled_for <= now()
       ORDER BY scheduled_for
       LIMIT $1`,
      [BATCH_SIZE],
    );

    let purged = 0;
    let failed = 0;
    for (const request of rows) {
      if (await this.purgeOne(request.id, request.user_id)) purged += 1;
      else failed += 1;
    }
    this.logger.log(`Purge finished: due=${rows.length} purged=${purged} failed=${failed}`);
    return { locked: true, due: rows.length, purged, failed };
  }

  private async purgeOne(requestId: string, userId: string): Promise<boolean> {
    try {
      const profile = await this.db.query<{ deleted_at: Date | null }>(
        'SELECT deleted_at FROM users WHERE id = $1',
        [userId],
      );
      // Safety net: only accounts the user actually asked to delete (soft-deleted) are purged.
      if (profile.rows[0] && profile.rows[0].deleted_at === null) {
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

      await this.db.transaction(async (client) => {
        await client.query('DELETE FROM users WHERE id = $1 AND deleted_at IS NOT NULL', [userId]);
        await client.query(
          `UPDATE deletion_requests
           SET processed_at = now(), attempts = attempts + 1, last_attempt_at = now(), last_error = NULL
           WHERE id = $1`,
          [requestId],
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
      await this.db.query(
        `UPDATE deletion_requests
         SET attempts = attempts + 1, last_attempt_at = now(), last_error = $2
         WHERE id = $1`,
        [requestId, message.slice(0, 500)],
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
