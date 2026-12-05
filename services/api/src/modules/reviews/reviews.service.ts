import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, type SelectQueryBuilder } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { Report, Review, ReviewHelpful, ReviewPhoto, User, Venue } from '../../database/entities';
import { selectAs } from '../../database/select-as';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import {
  isAllowedReviewPhotoUrl,
  REVIEW_PHOTO_BUCKET,
  reviewPhotoObjectPath,
} from '../uploads/review-photo-url';
import { UsersService } from '../users/users.service';
import type { CreateReviewDto } from './dto/create-review.dto';
import type { ReportDto } from './dto/report.dto';
import type { UpdateReviewDto } from './dto/update-review.dto';
import { moderateReviewText, primaryModerationReason } from './review-moderation';

export type ReviewPhotoStatus = 'pending' | 'approved' | 'rejected';

export interface ReviewPhotoItem {
  id: string;
  url: string;
  status: ReviewPhotoStatus;
}

interface ReviewRow {
  id: string;
  venue_id: string;
  user_id: string;
  author_name: string;
  overall_rating: number;
  cleanliness_rating: number | null;
  fun_rating: number | null;
  safety_rating: number | null;
  comment: string | null;
  photo_items: ReviewPhotoItem[];
  visit_date: string | null;
  helpful_count: number;
  status: string;
  created_at: Date;
}

type BaseReviewRow = Omit<ReviewRow, 'author_name' | 'photo_items'> & { display_name: string | null };

/** Raw review columns (pg types as returned: DATE/TIMESTAMPTZ → Date). `r` = reviews, `u` = author. */
const REVIEW_COLUMNS = {
  id: 'r.id',
  venue_id: 'r.venueId',
  user_id: 'r.userId',
  display_name: 'u.displayName',
  overall_rating: 'r.overallRating',
  cleanliness_rating: 'r.cleanlinessRating',
  fun_rating: 'r.funRating',
  safety_rating: 'r.safetyRating',
  comment: 'r.comment',
  visit_date: 'r.visitDate',
  helpful_count: 'r.helpfulCount',
  status: 'r.status',
  created_at: 'r.createdAt',
};

/**
 * Which photos a review row carries in `photo_items` (the only place photos are read from):
 * - `public`: approved photos only (venue review lists).
 * - `author`: every photo of the review with its status (the author's own views).
 */
type PhotoScope = 'public' | 'author';
const PHOTO_STATUSES: Record<PhotoScope, ReviewPhotoStatus[]> = {
  public: ['approved'],
  author: ['pending', 'approved', 'rejected'],
};

function toReview(row: ReviewRow) {
  return {
    id: row.id,
    venueId: row.venue_id,
    userId: row.user_id,
    authorName: row.author_name,
    overallRating: row.overall_rating,
    cleanlinessRating: row.cleanliness_rating,
    funRating: row.fun_rating,
    safetyRating: row.safety_rating,
    comment: row.comment,
    /** Non-rejected photo URLs (public views: approved only). */
    photos: row.photo_items.filter((photo) => photo.status !== 'rejected').map((photo) => photo.url),
    /** Same photos with ids (for POST /review-photos/:id/report) and moderation status. */
    photoItems: row.photo_items,
    visitDate: row.visit_date,
    helpfulCount: row.helpful_count,
    status: row.status,
    createdAt: row.created_at,
  };
}

/**
 * Throws 400 `invalid_photo_url` unless every URL is a review-photos object
 * minted by POST /uploads/review-photo for this user and venue.
 */
export function assertReviewPhotos(
  photos: string[] | undefined,
  userId: string,
  venueId: string,
  supabaseUrl: string | undefined = process.env.SUPABASE_URL,
): void {
  if (!photos?.length) return;
  const allowed =
    !!supabaseUrl &&
    photos.every((url) => isAllowedReviewPhotoUrl(url, { supabaseUrl, userId, venueId }));
  if (!allowed) {
    throw new BadRequestException({
      message: 'photos must be URLs returned by POST /uploads/review-photo for this venue.',
      error: 'Bad Request',
      code: 'invalid_photo_url',
    });
  }
}

/**
 * Status after an edit: auto-moderation decides, except that a review a
 * moderator rejected goes back to `pending` rather than straight to `published`.
 */
export function statusAfterEdit(
  comment: string | null,
  currentStatus: string,
): 'pending' | 'published' {
  const { status } = moderateReviewText(comment);
  if (status === 'pending' || currentStatus === 'rejected') return 'pending';
  return 'published';
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string }).code === '23505';
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  /** Best-effort removal of review-photos objects; failures are logged and never fail the request. */
  private async removeStorageObjects(paths: string[]): Promise<void> {
    if (paths.length > 0) {
      await this.supabaseAdmin.removeObjects(REVIEW_PHOTO_BUCKET, paths);
    }
  }

  /** Reviews joined with their author, selecting REVIEW_COLUMNS (+ `extra`). */
  private reviewQuery(
    manager: EntityManager,
    extra: Record<string, string> = {},
  ): SelectQueryBuilder<Review> {
    const qb = manager.getRepository(Review).createQueryBuilder('r').innerJoin('r.user', 'u');
    return selectAs(qb, { ...REVIEW_COLUMNS, ...extra });
  }

  /** Adds `author_name` and the `photo_items` of `scope` to raw review rows (one extra query). */
  private async withPhotos<T extends BaseReviewRow>(
    manager: EntityManager,
    rows: T[],
    scope: PhotoScope,
  ): Promise<Array<T & ReviewRow>> {
    const photos = rows.length
      ? await manager.getRepository(ReviewPhoto).find({
          select: { id: true, reviewId: true, url: true, status: true },
          where: { reviewId: In(rows.map((row) => row.id)), status: In(PHOTO_STATUSES[scope]) },
          order: { position: 'ASC', createdAt: 'ASC' },
        })
      : [];
    return rows.map((row) => ({
      ...row,
      author_name: row.display_name || 'Parent',
      photo_items: photos
        .filter((photo) => photo.reviewId === row.id)
        .map((photo) => ({ id: photo.id, url: photo.url, status: photo.status as ReviewPhotoStatus })),
    }));
  }

  /** One review as its author sees it (any photo status), or undefined. */
  private async authorView(manager: EntityManager, reviewId: string): Promise<ReviewRow | undefined> {
    const row = await this.reviewQuery(manager)
      .where('r.id = :reviewId', { reviewId })
      .getRawOne<BaseReviewRow>();
    return row ? (await this.withPhotos(manager, [row], 'author'))[0] : undefined;
  }

  /** Inserts `urls` as pending photos of a review (urls were checked by assertReviewPhotos). */
  private async insertPendingPhotos(
    manager: EntityManager,
    reviewId: string,
    userId: string,
    venueId: string,
    urls: string[],
    firstPosition = 0,
  ): Promise<void> {
    const supabaseUrl = process.env.SUPABASE_URL;
    if (!supabaseUrl || urls.length === 0) return;
    // ON CONFLICT DO NOTHING: a URL already attached to the review (review_photos_review_id_url_key)
    // is skipped, also when two requests attach it at the same time.
    await manager
      .createQueryBuilder()
      .insert()
      .into(ReviewPhoto)
      .values(
        urls.map((url, i) => ({
          reviewId,
          userId,
          storagePath: reviewPhotoObjectPath(url, { supabaseUrl, userId, venueId }) as string,
          url,
          position: firstPosition + i,
          status: 'pending',
        })),
      )
      .orIgnore()
      .execute();
  }

  async listForVenue(venueId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    const manager = this.dataSource.manager;
    const visible = (qb: SelectQueryBuilder<Review>) =>
      qb
        .innerJoin('r.venue', 'v', 'v.status = :venueStatus', { venueStatus: 'published' })
        .where('r.venueId = :venueId', { venueId })
        .andWhere('r.status = :status', { status: 'published' });

    const [rows, total] = await Promise.all([
      visible(this.reviewQuery(manager))
        .orderBy('r.helpfulCount', 'DESC')
        .addOrderBy('r.createdAt', 'DESC')
        .limit(limit)
        .offset(offset)
        .getRawMany<BaseReviewRow>(),
      visible(manager.getRepository(Review).createQueryBuilder('r')).getCount(),
    ]);
    const items = await this.withPhotos(manager, rows, 'public');

    return {
      items: items.map(toReview),
      page,
      limit,
      total,
      hasMore: offset + items.length < total,
    };
  }

  /** All of the caller's reviews, any status, newest first (GET /users/me/reviews). */
  async listMine(user: AuthenticatedUser, page: number, limit: number) {
    await this.usersService.requireProfile(user);
    const offset = (page - 1) * limit;
    const manager = this.dataSource.manager;
    const [rows, total] = await Promise.all([
      this.reviewQuery(manager, { venue_name: 'v.name', venue_slug: 'v.slug' })
        .innerJoin('r.venue', 'v')
        .where('r.userId = :userId', { userId: user.id })
        .orderBy('r.createdAt', 'DESC')
        .limit(limit)
        .offset(offset)
        .getRawMany<BaseReviewRow & { venue_name: string; venue_slug: string }>(),
      manager.getRepository(Review).countBy({ userId: user.id }),
    ]);
    const items = await this.withPhotos(manager, rows, 'author');

    return {
      items: items.map((row) => ({
        ...toReview(row),
        venueName: row.venue_name,
        venueSlug: row.venue_slug,
      })),
      page,
      limit,
      total,
      hasMore: offset + items.length < total,
    };
  }

  /**
   * Age-verified users only; one review per venue (409 `review_exists`, edit
   * with PATCH /reviews/:id). Text with links, contact details or profanity
   * lands as `pending`, everything else as `published`.
   */
  async create(user: AuthenticatedUser, venueId: string, dto: CreateReviewDto) {
    await this.usersService.requireOnboarded(user);

    const venueIsPublic = await this.dataSource
      .getRepository(Venue)
      .existsBy({ id: venueId, status: 'published' });
    if (!venueIsPublic) {
      throw new NotFoundException('Venue not found.');
    }

    assertReviewPhotos(dto.photos, user.id, venueId);
    const { status, reasons } = moderateReviewText(dto.comment);

    try {
      // Photos start as 'pending': they only reach public endpoints after an admin approves them.
      const row = await this.dataSource.transaction(async (manager) => {
        // reviews_venue_user_key makes a concurrent second review fail with 23505 → 409.
        const inserted = await manager.insert(Review, {
          venueId,
          userId: user.id,
          overallRating: dto.overallRating,
          cleanlinessRating: dto.cleanlinessRating ?? null,
          funRating: dto.funRating ?? null,
          safetyRating: dto.safetyRating ?? null,
          comment: dto.comment ?? null,
          visitDate: dto.visitDate ?? null,
          status,
          moderationReason: primaryModerationReason(reasons),
        });
        const reviewId = (inserted.identifiers[0] as { id: string }).id;
        await this.insertPendingPhotos(manager, reviewId, user.id, venueId, dto.photos ?? []);
        return this.authorView(manager, reviewId);
      });
      return toReview(row as ReviewRow);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          message: 'You have already reviewed this venue. Edit it with PATCH /reviews/:id.',
          error: 'Conflict',
          code: 'review_exists',
        });
      }
      throw error;
    }
  }

  /** Author only. Omitted fields keep their value; the status is re-moderated. */
  async update(user: AuthenticatedUser, reviewId: string, dto: UpdateReviewDto) {
    await this.usersService.requireOnboarded(user);

    const review = await this.dataSource.getRepository(Review).findOne({
      select: { userId: true, venueId: true, status: true, comment: true },
      where: { id: reviewId },
    });
    if (!review) {
      throw new NotFoundException('Review not found.');
    }
    if (review.userId !== user.id) {
      throw new ForbiddenException('You can only edit your own reviews.');
    }

    assertReviewPhotos(dto.photos, user.id, review.venueId);
    const comment = dto.comment !== undefined ? dto.comment : review.comment;
    const status = statusAfterEdit(comment, review.status);
    const reason = primaryModerationReason(moderateReviewText(comment).reasons);

    // Omitted (or null) fields keep their stored value.
    const changes: QueryDeepPartialEntity<Review> = { status, moderationReason: reason };
    if (dto.overallRating != null) changes.overallRating = dto.overallRating;
    if (dto.cleanlinessRating != null) changes.cleanlinessRating = dto.cleanlinessRating;
    if (dto.funRating != null) changes.funRating = dto.funRating;
    if (dto.safetyRating != null) changes.safetyRating = dto.safetyRating;
    if (dto.comment != null) changes.comment = dto.comment;
    if (dto.visitDate != null) changes.visitDate = dto.visitDate;

    const { row, droppedPaths } = await this.dataSource.transaction(async (manager) => {
      const updated = await manager.update(Review, { id: reviewId }, changes);
      if (!updated.affected) return { row: undefined, droppedPaths: [] as string[] };

      let dropped: string[] = [];
      if (dto.photos !== undefined) {
        const keep = dto.photos;
        const existingPhotos = await manager.find(ReviewPhoto, {
          select: { url: true },
          where: { reviewId },
        });
        const known = new Set(existingPhotos.map((photo) => photo.url));
        // Dropped from the list: gone from the review. Rejected rows stay as the audit
        // trail (their object was deleted already) and are never revived by re-sending the URL.
        const removed = await manager
          .createQueryBuilder()
          .delete()
          .from(ReviewPhoto)
          .where('review_id = :reviewId', { reviewId })
          .andWhere('status <> :rejected', { rejected: 'rejected' })
          .andWhere('NOT (url = ANY(:keep))', { keep })
          .returning(['storagePath'])
          .execute();
        dropped = (removed.raw as Array<{ storage_path: string }>).map((photo) => photo.storage_path);
        const fresh = keep.filter((url) => !known.has(url));
        await this.insertPendingPhotos(
          manager,
          reviewId,
          review.userId,
          review.venueId,
          fresh,
          keep.length - fresh.length,
        );
      }

      return { row: await this.authorView(manager, reviewId), droppedPaths: dropped };
    });
    if (!row) {
      throw new NotFoundException('Review not found.');
    }
    // Objects dropped from the list would otherwise stay in the public bucket forever.
    await this.removeStorageObjects(droppedPaths);
    return toReview(row);
  }

  async remove(user: AuthenticatedUser, reviewId: string): Promise<{ deleted: true }> {
    const reviews = this.dataSource.getRepository(Review);
    const review = await reviews.findOne({ select: { userId: true }, where: { id: reviewId } });
    if (!review) {
      throw new NotFoundException('Review not found.');
    }

    const profile = await this.dataSource
      .getRepository(User)
      .findOne({ select: { role: true }, where: { id: user.id } });
    const isAdmin = profile?.role === 'admin';
    if (review.userId !== user.id && !isAdmin) {
      throw new ForbiddenException('You can only delete your own reviews.');
    }

    // Read before the DELETE: review_photos rows cascade with the review.
    const photos = await this.dataSource.getRepository(ReviewPhoto).find({
      select: { storagePath: true },
      where: { reviewId, status: Not('rejected') },
    });
    await reviews.delete({ id: reviewId });
    await this.removeStorageObjects(photos.map((photo) => photo.storagePath));
    return { deleted: true };
  }

  async markHelpful(user: AuthenticatedUser, reviewId: string) {
    await this.usersService.requireOnboarded(user);
    const reviews = this.dataSource.getRepository(Review);

    // Checked up front: otherwise the review_helpful FK violation surfaces as a 500.
    // Pending/rejected reviews are not publicly visible, so they are a 404 too.
    const target = await reviews.findOne({
      select: { userId: true },
      where: { id: reviewId, status: 'published' },
    });
    if (!target) {
      throw new NotFoundException('Review not found.');
    }
    if (target.userId === user.id) {
      throw new ForbiddenException({
        message: 'You cannot mark your own review as helpful.',
        error: 'Forbidden',
        code: 'own_review',
      });
    }

    const result = await this.dataSource.transaction(async (manager) => {
      // The (review_id, user_id) primary key decides: a repeated or concurrent second vote
      // inserts nothing (ON CONFLICT DO NOTHING) and the counter is not touched.
      const inserted = await manager
        .createQueryBuilder()
        .insert()
        .into(ReviewHelpful)
        .values({ reviewId, userId: user.id })
        .orIgnore()
        .returning(['reviewId'])
        .execute();
      if (!(inserted.raw as unknown[]).length) {
        return null;
      }

      // Atomic increment in the database (helpful_count = helpful_count + 1), never read-modify-write.
      const updated = await manager
        .createQueryBuilder()
        .update(Review)
        .set({ helpfulCount: () => 'helpful_count + 1' })
        .where('id = :reviewId AND status = :status', { reviewId, status: 'published' })
        .returning(['helpfulCount'])
        .execute();
      return (updated.raw as Array<{ helpful_count: number }>)[0]?.helpful_count ?? null;
    });

    if (result === null) {
      const current = await reviews.findOne({ select: { helpfulCount: true }, where: { id: reviewId } });
      if (!current) {
        throw new NotFoundException('Review not found.');
      }
      return { helpful: true, helpfulCount: current.helpfulCount };
    }

    return { helpful: true, helpfulCount: result };
  }

  async report(user: AuthenticatedUser, reviewId: string, dto: ReportDto) {
    await this.usersService.requireOnboarded(user);

    const exists = await this.dataSource.getRepository(Review).existsBy({ id: reviewId });
    if (!exists) {
      throw new NotFoundException('Review not found.');
    }

    try {
      await this.dataSource.getRepository(Report).insert({
        reporterId: user.id,
        targetType: 'review',
        targetId: reviewId,
        reason: dto.reason,
        details: dto.details ?? null,
      });
    } catch (error) {
      // reports_reporter_target_key (migration 010): one report per user per target.
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          message: 'You have already reported this review.',
          error: 'Conflict',
          code: 'already_reported',
        });
      }
      throw error;
    }

    return { reported: true };
  }

  /** Public approved photos only: ids come from `photoItems` of the review list. */
  async reportPhoto(user: AuthenticatedUser, photoId: string, dto: ReportDto) {
    await this.usersService.requireOnboarded(user);

    const exists = await this.dataSource
      .getRepository(ReviewPhoto)
      .existsBy({ id: photoId, status: 'approved' });
    if (!exists) {
      throw new NotFoundException('Photo not found.');
    }

    try {
      await this.dataSource.getRepository(Report).insert({
        reporterId: user.id,
        targetType: 'photo',
        targetId: photoId,
        reason: dto.reason,
        details: dto.details ?? null,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          message: 'You have already reported this photo.',
          error: 'Conflict',
          code: 'already_reported',
        });
      }
      throw error;
    }

    return { reported: true };
  }
}
