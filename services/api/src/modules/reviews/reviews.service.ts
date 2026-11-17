import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { DatabaseService } from '../../database/database.service';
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
import { moderateReviewText } from './review-moderation';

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
  photos: string[];
  visit_date: string | null;
  helpful_count: number;
  status: string;
  created_at: Date;
}

const REVIEW_COLUMNS = `
  r.id, r.venue_id, r.user_id,
  coalesce(nullif(u.display_name, ''), 'Parent') AS author_name,
  r.overall_rating, r.cleanliness_rating, r.fun_rating, r.safety_rating,
  r.comment, r.photos, r.visit_date, r.helpful_count, r.status, r.created_at
`;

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
    photos: row.photos,
    visitDate: row.visit_date,
    helpfulCount: row.helpful_count,
    status: row.status,
    createdAt: row.created_at,
  };
}

interface MyReviewRow extends ReviewRow {
  venue_name: string;
  venue_slug: string;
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

@Injectable()
export class ReviewsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly usersService: UsersService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  /**
   * Best-effort removal of review-photos objects behind `urls`. Only objects
   * the API minted for this user and venue are touched; failures are logged
   * by SupabaseAdminService and never fail the request.
   */
  private async deletePhotoObjects(
    urls: string[],
    userId: string,
    venueId: string,
  ): Promise<void> {
    const supabaseUrl = process.env.SUPABASE_URL;
    if (!supabaseUrl || urls.length === 0) return;
    const paths = urls
      .map((url) => reviewPhotoObjectPath(url, { supabaseUrl, userId, venueId }))
      .filter((path): path is string => path !== null);
    if (paths.length > 0) {
      await this.supabaseAdmin.removeObjects(REVIEW_PHOTO_BUCKET, paths);
    }
  }

  async listForVenue(venueId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    const [items, count] = await Promise.all([
      this.db.query<ReviewRow>(
        `SELECT ${REVIEW_COLUMNS}
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN venues v ON v.id = r.venue_id AND v.status = 'published'
         WHERE r.venue_id = $1 AND r.status = 'published'
         ORDER BY r.helpful_count DESC, r.created_at DESC
         LIMIT $2 OFFSET $3`,
        [venueId, limit, offset],
      ),
      this.db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM reviews r
         JOIN venues v ON v.id = r.venue_id AND v.status = 'published'
         WHERE r.venue_id = $1 AND r.status = 'published'`,
        [venueId],
      ),
    ]);

    const total = count.rows[0]?.total ?? 0;
    return {
      items: items.rows.map(toReview),
      page,
      limit,
      total,
      hasMore: offset + items.rows.length < total,
    };
  }

  /** All of the caller's reviews, any status, newest first (GET /users/me/reviews). */
  async listMine(user: AuthenticatedUser, page: number, limit: number) {
    await this.usersService.requireProfile(user);
    const offset = (page - 1) * limit;
    const [items, count] = await Promise.all([
      this.db.query<MyReviewRow>(
        `SELECT ${REVIEW_COLUMNS}, v.name AS venue_name, v.slug AS venue_slug
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         JOIN venues v ON v.id = r.venue_id
         WHERE r.user_id = $1
         ORDER BY r.created_at DESC
         LIMIT $2 OFFSET $3`,
        [user.id, limit, offset],
      ),
      this.db.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM reviews WHERE user_id = $1',
        [user.id],
      ),
    ]);

    const total = count.rows[0]?.total ?? 0;
    return {
      items: items.rows.map((row) => ({
        ...toReview(row),
        venueName: row.venue_name,
        venueSlug: row.venue_slug,
      })),
      page,
      limit,
      total,
      hasMore: offset + items.rows.length < total,
    };
  }

  /**
   * Age-verified users only; one review per venue (409 `review_exists`, edit
   * with PATCH /reviews/:id). Text with links, contact details or profanity
   * lands as `pending`, everything else as `published`.
   */
  async create(user: AuthenticatedUser, venueId: string, dto: CreateReviewDto) {
    await this.usersService.requireOnboarded(user);

    const venue = await this.db.query<{ id: string }>(
      "SELECT id FROM venues WHERE id = $1 AND status = 'published'",
      [venueId],
    );
    if (!venue.rows[0]) {
      throw new NotFoundException('Venue not found.');
    }

    assertReviewPhotos(dto.photos, user.id, venueId);
    const { status } = moderateReviewText(dto.comment);

    try {
      const { rows } = await this.db.query<ReviewRow>(
        `WITH inserted AS (
           INSERT INTO reviews (
             venue_id, user_id, overall_rating, cleanliness_rating, fun_rating,
             safety_rating, comment, photos, visit_date, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *
         )
         SELECT ${REVIEW_COLUMNS}
         FROM inserted r
         JOIN users u ON u.id = r.user_id`,
        [
          venueId,
          user.id,
          dto.overallRating,
          dto.cleanlinessRating ?? null,
          dto.funRating ?? null,
          dto.safetyRating ?? null,
          dto.comment ?? null,
          dto.photos ?? [],
          dto.visitDate ?? null,
          status,
        ],
      );
      return toReview(rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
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

    const existing = await this.db.query<{
      user_id: string;
      venue_id: string;
      status: string;
      comment: string | null;
      photos: string[];
    }>('SELECT user_id, venue_id, status, comment, photos FROM reviews WHERE id = $1', [reviewId]);
    const review = existing.rows[0];
    if (!review) {
      throw new NotFoundException('Review not found.');
    }
    if (review.user_id !== user.id) {
      throw new ForbiddenException('You can only edit your own reviews.');
    }

    assertReviewPhotos(dto.photos, user.id, review.venue_id);
    const comment = dto.comment !== undefined ? dto.comment : review.comment;
    const status = statusAfterEdit(comment, review.status);

    const { rows } = await this.db.query<ReviewRow>(
      `WITH updated AS (
         UPDATE reviews
         SET overall_rating     = COALESCE($2, overall_rating),
             cleanliness_rating = COALESCE($3, cleanliness_rating),
             fun_rating         = COALESCE($4, fun_rating),
             safety_rating      = COALESCE($5, safety_rating),
             comment            = COALESCE($6, comment),
             photos             = COALESCE($7, photos),
             visit_date         = COALESCE($8, visit_date),
             status             = $9
         WHERE id = $1
         RETURNING *
       )
       SELECT ${REVIEW_COLUMNS}
       FROM updated r
       JOIN users u ON u.id = r.user_id`,
      [
        reviewId,
        dto.overallRating ?? null,
        dto.cleanlinessRating ?? null,
        dto.funRating ?? null,
        dto.safetyRating ?? null,
        dto.comment ?? null,
        dto.photos ?? null,
        dto.visitDate ?? null,
        status,
      ],
    );
    if (!rows[0]) {
      throw new NotFoundException('Review not found.');
    }
    if (dto.photos !== undefined) {
      // Objects dropped from the list would otherwise stay in the public bucket forever.
      const kept = new Set(rows[0].photos);
      await this.deletePhotoObjects(
        review.photos.filter((url) => !kept.has(url)),
        review.user_id,
        review.venue_id,
      );
    }
    return toReview(rows[0]);
  }

  async remove(user: AuthenticatedUser, reviewId: string): Promise<{ deleted: true }> {
    const review = await this.db.query<{ user_id: string; venue_id: string; photos: string[] }>(
      'SELECT user_id, venue_id, photos FROM reviews WHERE id = $1',
      [reviewId],
    );
    if (!review.rows[0]) {
      throw new NotFoundException('Review not found.');
    }

    const profile = await this.db.query<{ role: string }>('SELECT role FROM users WHERE id = $1', [
      user.id,
    ]);
    const isAdmin = profile.rows[0]?.role === 'admin';
    if (review.rows[0].user_id !== user.id && !isAdmin) {
      throw new ForbiddenException('You can only delete your own reviews.');
    }

    await this.db.query('DELETE FROM reviews WHERE id = $1', [reviewId]);
    const { user_id: authorId, venue_id: venueId, photos } = review.rows[0];
    await this.deletePhotoObjects(photos ?? [], authorId, venueId);
    return { deleted: true };
  }

  async markHelpful(user: AuthenticatedUser, reviewId: string) {
    await this.usersService.requireOnboarded(user);

    // Checked up front: otherwise the review_helpful FK violation surfaces as a 500.
    // Pending/rejected reviews are not publicly visible, so they are a 404 too.
    const target = await this.db.query<{ user_id: string }>(
      "SELECT user_id FROM reviews WHERE id = $1 AND status = 'published'",
      [reviewId],
    );
    if (!target.rowCount) {
      throw new NotFoundException('Review not found.');
    }
    if (target.rows[0]?.user_id === user.id) {
      throw new ForbiddenException({
        message: 'You cannot mark your own review as helpful.',
        error: 'Forbidden',
        code: 'own_review',
      });
    }

    const result = await this.db.transaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO review_helpful (review_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (review_id, user_id) DO NOTHING
         RETURNING review_id`,
        [reviewId, user.id],
      );

      if (!inserted.rowCount) {
        return null;
      }

      const updated = await client.query<{ helpful_count: number }>(
        `UPDATE reviews SET helpful_count = helpful_count + 1
         WHERE id = $1 AND status = 'published'
         RETURNING helpful_count`,
        [reviewId],
      );
      return updated.rows[0]?.helpful_count ?? null;
    });

    if (result === null) {
      const exists = await this.db.query('SELECT 1 FROM reviews WHERE id = $1', [reviewId]);
      if (!exists.rowCount) {
        throw new NotFoundException('Review not found.');
      }
      const current = await this.db.query<{ helpful_count: number }>(
        'SELECT helpful_count FROM reviews WHERE id = $1',
        [reviewId],
      );
      return { helpful: true, helpfulCount: current.rows[0]?.helpful_count ?? 0 };
    }

    return { helpful: true, helpfulCount: result };
  }

  async report(user: AuthenticatedUser, reviewId: string, dto: ReportDto) {
    await this.usersService.requireOnboarded(user);

    const exists = await this.db.query('SELECT 1 FROM reviews WHERE id = $1', [reviewId]);
    if (!exists.rowCount) {
      throw new NotFoundException('Review not found.');
    }

    try {
      await this.db.query(
        `INSERT INTO reports (reporter_id, target_type, target_id, reason, details)
         VALUES ($1, 'review', $2, $3, $4)`,
        [user.id, reviewId, dto.reason, dto.details ?? null],
      );
    } catch (error) {
      // reports_reporter_target_key (migration 010): one report per user per target.
      if ((error as { code?: string }).code === '23505') {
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
}
