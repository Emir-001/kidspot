import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { ConsentRecord, DeletionRequest, Review, User } from '../../database/entities';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { REVIEW_PHOTO_BUCKET } from '../uploads/review-photo-url';
import type { UpdateProfileDto } from './dto/update-profile.dto';

export function toPublicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    locale: user.locale,
    ageVerified: user.ageVerified,
    parentalConsent: user.parentalConsent,
    /** Passed the 18+ gate via POST /auth/sync; clients send others to onboarding. */
    onboarded: user.ageVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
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
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  /** Active (not soft-deleted) profile, or null. */
  findProfile(userId: string): Promise<User | null> {
    return this.users.findOneBy({ id: userId, deletedAt: IsNull() });
  }

  /**
   * Profiles are only created by POST /auth/sync (age gate + consents).
   * Write endpoints (reviews, votes, reports, uploads) call this and get
   * 403 `profile_incomplete` until the user has been onboarded.
   */
  async requireOnboarded(user: AuthenticatedUser): Promise<User> {
    const profile = await this.findProfile(user.id);
    if (!profile?.ageVerified) {
      throw profileIncomplete(403);
    }
    return profile;
  }

  async requireProfile(user: AuthenticatedUser): Promise<User> {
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
    // Omitted (or null) fields keep their value. With nothing to change the row is still
    // touched, as before: users_touch_trigger bumps updated_at on every UPDATE.
    const changes: QueryDeepPartialEntity<User> = {};
    if (dto.displayName != null) changes.displayName = dto.displayName;
    if (dto.locale != null) changes.locale = dto.locale;
    if (Object.keys(changes).length === 0) changes.updatedAt = () => 'now()';

    const result = await this.users
      .createQueryBuilder()
      .update(User)
      .set(changes)
      .where('id = :id AND deleted_at IS NULL', { id: user.id })
      .execute();
    const updated = result.affected ? await this.findProfile(user.id) : null;
    if (!updated) {
      throw profileIncomplete(404);
    }
    return toPublicUser(updated);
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
    const scheduledFor = await this.dataSource.transaction(async (manager) => {
      // The UPDATE row-locks the profile until commit: a concurrent second request
      // waits, then sees deleted_at set, matches nothing and queues no duplicate.
      const soft = await manager
        .createQueryBuilder()
        .update(User)
        .set({ deletedAt: () => 'now()', email: () => "id::text || '@deleted.invalid'" })
        .where('id = :id AND deleted_at IS NULL', { id: user.id })
        .execute();
      let queuedFor: Date | null = null;
      if (soft.affected) {
        const queued = await manager
          .createQueryBuilder()
          .insert()
          .into(DeletionRequest)
          .values({ userId: user.id })
          .returning(['scheduled_for'])
          .execute();
        queuedFor = (queued.raw as Array<{ scheduled_for: Date }>)[0]?.scheduled_for ?? null;
      }
      await manager.update(Review, { userId: user.id, status: Not('removed') }, { status: 'removed' });
      return queuedFor;
    });

    const photosDeleted = await this.supabaseAdmin.deleteUserFolder(REVIEW_PHOTO_BUCKET, user.id);
    const authUserDeleted = await this.supabaseAdmin.deleteAuthUser(user.id);
    return { scheduledFor, authUserDeleted, photosDeleted };
  }

  /** GDPR Art. 20 data export — JSON of everything tied to the account. */
  async exportMe(user: AuthenticatedUser) {
    const profile = await this.requireProfile(user);
    // getRawMany(): the export keeps its snake_case keys.
    const [reviews, consents] = await Promise.all([
      this.dataSource
        .getRepository(Review)
        .createQueryBuilder('r')
        .select('r.id', 'id')
        .addSelect('r.venueId', 'venue_id')
        .addSelect('r.overallRating', 'overall_rating')
        .addSelect('r.comment', 'comment')
        .addSelect('r.createdAt', 'created_at')
        .where('r.userId = :userId', { userId: user.id })
        .orderBy('r.createdAt')
        .getRawMany(),
      this.dataSource
        .getRepository(ConsentRecord)
        .createQueryBuilder('c')
        .select('c.consentType', 'consent_type')
        .addSelect('c.granted', 'granted')
        .addSelect('c.policyVersion', 'policy_version')
        .addSelect('c.createdAt', 'created_at')
        .where('c.userId = :userId', { userId: user.id })
        .orderBy('c.createdAt')
        .getRawMany(),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      profile: toPublicUser(profile),
      reviews,
      consents,
    };
  }
}
