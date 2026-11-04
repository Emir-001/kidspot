import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { DatabaseService } from '../../database/database.service';
import type { UpdateProfileDto } from './dto/update-profile.dto';

interface UserRow {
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

const SELECT_USER = `
  SELECT id, email, display_name, role, locale, age_verified, parental_consent,
         created_at, updated_at
  FROM users
  WHERE id = $1 AND deleted_at IS NULL
`;

function toPublicUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    locale: row.locale,
    ageVerified: row.age_verified,
    parentalConsent: row.parental_consent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Makes sure a profile exists for the authenticated identity.
   * Keeps the client from having to call /auth/sync before any read.
   */
  async ensureProfile(user: AuthenticatedUser): Promise<UserRow> {
    const existing = await this.db.query<UserRow>(SELECT_USER, [user.id]);
    if (existing.rows[0]) {
      return existing.rows[0];
    }

    const email = user.email ?? `${user.id}@unknown.local`;
    const inserted = await this.db.query<UserRow>(
      `INSERT INTO users (id, email, display_name)
       VALUES ($1, $2, NULL)
       ON CONFLICT (id) DO NOTHING
       RETURNING id, email, display_name, role, locale, age_verified, parental_consent,
                 created_at, updated_at`,
      [user.id, email],
    );

    if (inserted.rows[0]) {
      return inserted.rows[0];
    }

    const retry = await this.db.query<UserRow>(SELECT_USER, [user.id]);
    if (!retry.rows[0]) {
      throw new NotFoundException('User profile not found.');
    }
    return retry.rows[0];
  }

  async getMe(user: AuthenticatedUser) {
    return toPublicUser(await this.ensureProfile(user));
  }

  async updateMe(user: AuthenticatedUser, dto: UpdateProfileDto) {
    await this.ensureProfile(user);
    const { rows } = await this.db.query<UserRow>(
      `UPDATE users
       SET display_name = COALESCE($2, display_name),
           locale = COALESCE($3, locale)
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, email, display_name, role, locale, age_verified, parental_consent,
                 created_at, updated_at`,
      [user.id, dto.displayName ?? null, dto.locale ?? null],
    );

    if (!rows[0]) {
      throw new NotFoundException('User profile not found.');
    }
    return toPublicUser(rows[0]);
  }

  /**
   * GDPR/KVKK right to erasure. The profile is soft-deleted immediately
   * (auth sessions stop working) and purged by a scheduled job after 30 days.
   */
  async requestDeletion(user: AuthenticatedUser): Promise<{ scheduledFor: Date }> {
    await this.ensureProfile(user);
    const { rows } = await this.db.query<{ scheduled_for: Date }>(
      `WITH soft AS (
         UPDATE users SET deleted_at = now()
         WHERE id = $1 AND deleted_at IS NULL
       )
       INSERT INTO deletion_requests (user_id)
       VALUES ($1)
       RETURNING scheduled_for`,
      [user.id],
    );
    return { scheduledFor: rows[0].scheduled_for };
  }

  /** GDPR Art. 20 data export — JSON of everything tied to the account. */
  async exportMe(user: AuthenticatedUser) {
    const profile = await this.ensureProfile(user);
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
