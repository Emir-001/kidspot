import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
} from '@nestjs/common';
import { isIP } from 'node:net';
import { DatabaseService } from '../../database/database.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { toPublicUser, USER_COLUMNS, type UserRow } from '../users/users.service';
import { isOldEnough, isPlausibleBirthYear, MIN_USER_AGE } from './age-gate';
import type { AuthSyncDto } from './dto/auth-sync.dto';
import { SupabaseAdminService } from './supabase-admin.service';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  /**
   * Onboarding after a Supabase sign-up/sign-in: 18+ age gate, profile upsert
   * and an append-only consent audit trail (terms, privacy, optional marketing).
   * Age is the worst case for the birth year (see age-gate.ts).
   * Under-18: no profile is kept (an existing one is deleted together with its
   * data) and the Supabase auth user is deleted too, best effort.
   */
  async sync(authUser: AuthenticatedUser, input: AuthSyncDto, meta: RequestMeta = {}) {
    if (!isPlausibleBirthYear(input.birthYear)) {
      throw new BadRequestException({
        message: 'birthYear cannot be in the future.',
        error: 'Bad Request',
        code: 'invalid_birth_year',
      });
    }

    if (!isOldEnough(input.birthYear)) {
      await this.db.query('DELETE FROM users WHERE id = $1', [authUser.id]);
      await this.supabaseAdmin.deleteAuthUser(authUser.id);
      throw new ForbiddenException({
        message:
          `KidSpot accounts are for adults (${MIN_USER_AGE}+) only. As we only ask for your ` +
          'birth year, we have to assume your birthday has not come yet this year. ' +
          'You are welcome to sign up again once you are sure to be 18.',
        error: 'Forbidden',
        code: 'age_restricted',
      });
    }

    const email = authUser.email;
    if (!email) {
      throw new BadRequestException({
        message: 'The access token carries no email address.',
        error: 'Bad Request',
        code: 'email_required',
      });
    }

    const ip = meta.ip && isIP(meta.ip) ? meta.ip : null;
    const userAgent = meta.userAgent ? meta.userAgent.slice(0, 512) : null;

    let row: UserRow | undefined;
    try {
      row = await this.db.transaction(async (client) => {
        const { rows } = await client.query<UserRow>(
          `INSERT INTO users (id, email, display_name, locale, birth_year, age_verified, parental_consent)
           VALUES ($1, $2, $3, COALESCE($4, 'en'), $5, TRUE, 'not_required')
           ON CONFLICT (id) DO UPDATE
             SET email = EXCLUDED.email,
                 display_name = COALESCE(EXCLUDED.display_name, users.display_name),
                 -- $4 (not EXCLUDED) so an omitted locale keeps the stored one.
                 locale = COALESCE($4, users.locale),
                 birth_year = EXCLUDED.birth_year,
                 age_verified = TRUE,
                 parental_consent = 'not_required',
                 updated_at = now()
             WHERE users.deleted_at IS NULL
           RETURNING ${USER_COLUMNS}`,
          [authUser.id, email, input.displayName ?? null, input.locale ?? null, input.birthYear],
        );
        if (!rows[0]) {
          // Conflict on a soft-deleted profile: the update was skipped.
          return undefined;
        }

        const consents: Array<[string, boolean]> = [
          ['terms', true],
          ['privacy', true],
        ];
        if (input.marketingOptIn !== undefined) {
          consents.push(['marketing', input.marketingOptIn]);
        }
        for (const [type, granted] of consents) {
          await client.query(
            `INSERT INTO consent_records
               (user_id, consent_type, granted, policy_version, ip_address, user_agent)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [authUser.id, type, granted, input.policyVersion, ip, userAgent],
          );
        }
        return rows[0];
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException({
          message: 'This email address belongs to another KidSpot profile.',
          error: 'Conflict',
          code: 'email_in_use',
        });
      }
      throw error;
    }

    if (!row) {
      throw new GoneException({
        message: 'This account has been deleted.',
        error: 'Gone',
        code: 'account_deleted',
      });
    }

    return toPublicUser(row);
  }
}
