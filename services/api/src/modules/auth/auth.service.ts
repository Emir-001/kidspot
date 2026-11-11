import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import type { AuthSyncDto } from './dto/auth-sync.dto';

const MIN_AGE_WITHOUT_CONSENT = 13;

export interface UserRecord {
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

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Creates or refreshes the product profile after a Supabase sign-up/sign-in.
   * Age gate: under-13 accounts stay unverified until a parent consents.
   */
  async sync(authUser: AuthenticatedUser, input: AuthSyncDto) {
    const email = authUser.email;
    if (!email) {
      throw new Error('Authenticated user has no email.');
    }

    const currentYear = new Date().getFullYear();
    const age = input.birthYear ? currentYear - input.birthYear : null;
    const underage = age !== null && age < MIN_AGE_WITHOUT_CONSENT;

    const ageVerified = age === null ? false : !underage || Boolean(input.parentalConsentToken);
    const parentalConsent = underage
      ? input.parentalConsentToken
        ? 'granted'
        : 'pending'
      : 'not_required';

    const { rows } = await this.db.query<UserRecord>(
      `INSERT INTO users (id, email, display_name, locale, birth_year, age_verified, parental_consent)
       VALUES ($1, $2, $3, COALESCE($4, 'en'), $5, $6, $7)
       ON CONFLICT (id) DO UPDATE
         SET email = EXCLUDED.email,
             display_name = COALESCE(EXCLUDED.display_name, users.display_name),
             -- $4 (not EXCLUDED) so an omitted locale keeps the stored one.
             locale = COALESCE($4, users.locale),
             age_verified = CASE WHEN EXCLUDED.age_verified THEN TRUE ELSE users.age_verified END,
             parental_consent = CASE
                 WHEN users.parental_consent = 'granted' THEN users.parental_consent
                 ELSE EXCLUDED.parental_consent
             END,
             updated_at = now()
       RETURNING id, email, display_name, role, locale, age_verified, parental_consent,
                 created_at, updated_at`,
      [
        authUser.id,
        email,
        input.displayName ?? null,
        input.locale ?? null,
        input.birthYear ?? null,
        ageVerified,
        parentalConsent,
      ],
    );

    if (input.birthYear) {
      await this.db.query(
        `INSERT INTO consent_records (user_id, consent_type, granted, policy_version)
         VALUES ($1, 'terms', TRUE, '2026-11-01')`,
        [authUser.id],
      );
    }

    const row = rows[0];
    // Same camelCase shape as GET /users/me (shared-types `User`).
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
}
