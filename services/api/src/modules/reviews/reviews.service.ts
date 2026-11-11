import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { DatabaseService } from '../../database/database.service';
import { UsersService } from '../users/users.service';
import type { CreateReviewDto } from './dto/create-review.dto';
import type { ReportDto } from './dto/report.dto';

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

@Injectable()
export class ReviewsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly usersService: UsersService,
  ) {}

  async listForVenue(venueId: string, page: number, limit: number) {
    const offset = (page - 1) * limit;
    const [items, count] = await Promise.all([
      this.db.query<ReviewRow>(
        `SELECT ${REVIEW_COLUMNS}
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.venue_id = $1 AND r.status = 'published'
         ORDER BY r.helpful_count DESC, r.created_at DESC
         LIMIT $2 OFFSET $3`,
        [venueId, limit, offset],
      ),
      this.db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM reviews
         WHERE venue_id = $1 AND status = 'published'`,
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

  async create(user: AuthenticatedUser, venueId: string, dto: CreateReviewDto) {
    await this.usersService.ensureProfile(user);

    const venue = await this.db.query<{ id: string }>(
      "SELECT id FROM venues WHERE id = $1 AND status = 'published'",
      [venueId],
    );
    if (!venue.rows[0]) {
      throw new NotFoundException('Venue not found.');
    }

    try {
      const { rows } = await this.db.query<ReviewRow>(
        `WITH inserted AS (
           INSERT INTO reviews (
             venue_id, user_id, overall_rating, cleanliness_rating, fun_rating,
             safety_rating, comment, photos, visit_date
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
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
        ],
      );
      return toReview(rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException(
          'You have already reviewed this venue this month.',
        );
      }
      throw error;
    }
  }

  async remove(user: AuthenticatedUser, reviewId: string): Promise<{ deleted: true }> {
    const review = await this.db.query<{ user_id: string }>(
      'SELECT user_id FROM reviews WHERE id = $1',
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
    return { deleted: true };
  }

  async markHelpful(user: AuthenticatedUser, reviewId: string) {
    await this.usersService.ensureProfile(user);

    // Checked up front: otherwise the review_helpful FK violation surfaces as a 500.
    // Pending/rejected reviews are not publicly visible, so they are a 404 too.
    const target = await this.db.query(
      "SELECT 1 FROM reviews WHERE id = $1 AND status = 'published'",
      [reviewId],
    );
    if (!target.rowCount) {
      throw new NotFoundException('Review not found.');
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
    await this.usersService.ensureProfile(user);

    const exists = await this.db.query('SELECT 1 FROM reviews WHERE id = $1', [reviewId]);
    if (!exists.rowCount) {
      throw new NotFoundException('Review not found.');
    }

    await this.db.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, details)
       VALUES ($1, 'review', $2, $3, $4)`,
      [user.id, reviewId, dto.reason, dto.details ?? null],
    );

    return { reported: true };
  }
}
