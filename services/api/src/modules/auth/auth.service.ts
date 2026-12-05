import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { isIP } from 'node:net';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { ConsentRecord, User } from '../../database/entities';
import { toPublicUser } from '../users/users.service';
import { isOldEnough, isPlausibleBirthYear, MIN_USER_AGE } from './age-gate';
import type { AuthSyncDto } from './dto/auth-sync.dto';
import { SupabaseAdminService } from './supabase-admin.service';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

/** Thrown inside the transaction when the email belongs to another profile. */
class EmailInUse extends Error {}

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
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
      await this.dataSource.getRepository(User).delete({ id: authUser.id });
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

    let profile: User | undefined;
    try {
      profile = await this.dataSource.transaction(async (manager) => {
        // 1) New profile: INSERT ... ON CONFLICT DO NOTHING. Two concurrent first syncs
        //    cannot both insert: the loser's insert waits for the winner and then does nothing.
        const inserted = await manager
          .createQueryBuilder()
          .insert()
          .into(User)
          .values({
            id: authUser.id,
            email,
            displayName: input.displayName ?? null,
            locale: input.locale ?? 'en',
            birthYear: input.birthYear,
            ageVerified: true,
            parentalConsent: 'not_required',
          })
          .orIgnore()
          .returning(['id'])
          .execute();

        if (!inserted.raw.length) {
          // 2) Existing profile: lock the row (SELECT ... FOR UPDATE) and update it.
          const existing = await manager
            .getRepository(User)
            .createQueryBuilder('u')
            .where('u.id = :id', { id: authUser.id })
            .setLock('pessimistic_write')
            .getOne();
          // No row with this id, so the ignored conflict was on users_email_key.
          if (!existing) throw new EmailInUse();
          // Soft-deleted profile: left untouched.
          if (existing.deletedAt !== null) return undefined;

          await manager.update(User, { id: authUser.id }, {
            email,
            // An omitted display name / locale keeps the stored one.
            displayName: input.displayName ?? existing.displayName,
            locale: input.locale ?? existing.locale,
            birthYear: input.birthYear,
            ageVerified: true,
            parentalConsent: 'not_required',
            updatedAt: () => 'now()',
          });
        }

        const consents: Array<[string, boolean]> = [
          ['terms', true],
          ['privacy', true],
        ];
        if (input.marketingOptIn !== undefined) {
          consents.push(['marketing', input.marketingOptIn]);
        }
        await manager.insert(
          ConsentRecord,
          consents.map(([consentType, granted]) => ({
            userId: authUser.id,
            consentType,
            granted,
            policyVersion: input.policyVersion,
            ipAddress: ip,
            userAgent,
          })),
        );
        return manager.findOneByOrFail(User, { id: authUser.id });
      });
    } catch (error) {
      if (error instanceof EmailInUse || (error as { code?: string }).code === '23505') {
        throw new ConflictException({
          message: 'This email address belongs to another KidSpot profile.',
          error: 'Conflict',
          code: 'email_in_use',
        });
      }
      throw error;
    }

    if (!profile) {
      throw new GoneException({
        message: 'This account has been deleted.',
        error: 'Gone',
        code: 'account_deleted',
      });
    }

    return toPublicUser(profile);
  }
}
