import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { DatabaseService } from '../../database/database.service';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { REVIEW_PHOTO_BUCKET } from '../uploads/review-photo-url';
import type { UpdateProfileDto } from './dto/update-profile.dto';

export interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  locale: string;
  age_verified: boolean;
  parental_consent: string;
  created_at: Date;
  updated_at: Date;
}

export const USER_COLUMNS = `id, email, display_name, role, locale, age_verified, parental_consent,
         created_at, updated_at`;

const SELECT_USER = `
  SELECT ${USER_COLUMNS}
  FROM users
  WHERE id = $1 AND deleted_at IS NULL
`;

export function toPublicUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    locale: row.locale,
    ageVerified: row.age_verified,
    parentalConsent: row.parental_consent,
    /** Passed the 18+ gate via POST /auth/sync; clients send others to onboarding. */
    onboarded: row.age_verified,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function profileIncomplete(status: 403 | 404) {
  const body = {
    message: 'Complete onboarding (POST /auth/sync) first.',
    code: 'profile_incomplete',
  };
  return status === 404
    ? new NotFoundException({ ...body, error: 'Not Found' })
    : new ForbiddenException({ ...body, error: 'Forbidden' });
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  async findProfile(userId: string): Promise<UserRow | null> {
    const { rows } = await this.db.query<UserRow>(SELECT_USER, [userId]);
    return rows[0] ?? null;
  }

  /**
   * Profiles are only created by POST /auth/sync (age gate + consents).
   * Write endpoints (reviews, votes, reports, uploads) call this and get
   * 403 `profile_incomplete` until the user has been onboarded.
   */
  async requireOnboarded(user: AuthenticatedUser): Promise<UserRow> {
    const profile = await this.findProfile(user.id);
    if (!profile?.age_verified) {
      throw profileIncomplete(403);
    }
    return profile;
  }

  async requireProfile(user: AuthenticatedUser): Promise<UserRow> {
    const profile = await this.findProfile(user.id);
    if (!profile) {
      throw profileIncomplete(404);
    }
    return profile;
  }

  async getMe(user: AuthenticatedUser) {
    return toPublicUser(await this.requireProfile(user));
  }

  async updateMe(user: AuthenticatedUser, dto: UpdateProfileDto) {
    await this.requireProfile(user);
    const { rows } = await this.db.query<UserRow>(
      `UPDATE users
       SET display_name = COALESCE($2, display_name),
           locale = COALESCE($3, locale)
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING ${USER_COLUMNS}`,
      [user.id, dto.displayName ?? null, dto.locale ?? null],
    );

    if (!rows[0]) {
      throw profileIncomplete(404);
    }
    return toPublicUser(rows[0]);
  }

  /**
   * GDPR/KVKK right to erasure.
   * - Product profile: soft-deleted now, its email replaced by a placeholder
   *   (frees the address for a new sign-up) and purged by a scheduled job
   *   after 30 days via `deletion_requests`.
   * - Reviews: set to `removed` in the same transaction, so they leave public
   *   lists, category ratings and (via reviews_rating_trigger) the venue
   *   averages/counts that /venues and /search show, right away.
   * - Review photos: every object under `<userId>/` in review-photos is
   *   deleted with the service role.
   * - Supabase auth identity: deleted immediately with the service role, so
   *   the user can no longer sign in or refresh a session.
   * Photo and auth deletion are best effort (`photosDeleted` /
   * `authUserDeleted` = false on failure); the request is still queued and the
   * purge job must repeat both (idempotent) when it processes the row.
   * A user who never finished onboarding has no profile: only storage and the
   * auth identity are cleaned up and `scheduledFor` is null.
   */
  async requestDeletion(
    user: AuthenticatedUser,
  ): Promise<{ scheduledFor: Date | null; authUserDeleted: boolean; photosDeleted: boolean }> {
    const rows = await this.db.transaction(async (client) => {
      const queued = await client.query<{ scheduled_for: Date }>(
        `WITH soft AS (
           UPDATE users
           SET deleted_at = now(),
               email = id::text || '@deleted.invalid'
           WHERE id = $1 AND deleted_at IS NULL
           RETURNING id
         )
         INSERT INTO deletion_requests (user_id)
         SELECT id FROM soft
         RETURNING scheduled_for`,
        [user.id],
      );
      await client.query(
        "UPDATE reviews SET status = 'removed' WHERE user_id = $1 AND status <> 'removed'",
        [user.id],
      );
      return queued.rows;
    });

    const photosDeleted = await this.supabaseAdmin.deleteUserFolder(REVIEW_PHOTO_BUCKET, user.id);
    const authUserDeleted = await this.supabaseAdmin.deleteAuthUser(user.id);
    return { scheduledFor: rows[0]?.scheduled_for ?? null, authUserDeleted, photosDeleted };
  }

  /** GDPR Art. 20 data export — JSON of everything tied to the account. */
  async exportMe(user: AuthenticatedUser) {
    const profile = await this.requireProfile(user);
    const [reviews, consents] = await Promise.all([
      this.db.query(
        `SELECT id, venue_id, overall_rating, comment, created_at
         FROM reviews WHERE user_id = $1 ORDER BY created_at`,
        [user.id],
      ),
      this.db.query(
        `SELECT consent_type, granted, policy_version, created_at
         FROM consent_records WHERE user_id = $1 ORDER BY created_at`,
        [user.id],
      ),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      profile: toPublicUser(profile),
      reviews: reviews.rows,
      consents: consents.rows,
    };
  }
}
