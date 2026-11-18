import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { DatabaseService } from '../../database/database.service';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { REVIEW_PHOTO_BUCKET } from '../uploads/review-photo-url';

type Queryable = Pick<PoolClient, 'query'>;
type TargetType = 'review' | 'photo' | 'venue';

interface PhotoJson {
  id: string;
  url: string;
  status: string;
  createdAt: string;
}

interface AdminReviewRow {
  id: string;
  venue_id: string;
  venue_name: string;
  venue_slug: string;
  user_id: string;
  author_name: string;
  overall_rating: number;
  comment: string | null;
  status: string;
  moderation_reason: string | null;
  report_count: number;
  created_at: Date;
  photos: PhotoJson[];
}

interface AdminPhotoRow {
  id: string;
  review_id: string;
  venue_name: string;
  venue_slug: string;
  url: string;
  status: string;
  created_at: Date;
}

interface AdminVenueRow {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string | null;
  venue_type: string;
  status: string;
  owner_user_id: string | null;
  owner_display_name: string | null;
  created_at: Date;
  updated_at: Date;
}

interface AdminReportRow {
  id: string;
  target_type: TargetType;
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  reporter_id: string | null;
  created_at: Date;
  review_comment: string | null;
  review_status: string | null;
  photo_url: string | null;
  photo_status: string | null;
  photo_venue_name: string | null;
  photo_venue_slug: string | null;
  review_venue_name: string | null;
  review_venue_slug: string | null;
  venue_name: string | null;
  venue_slug: string | null;
  venue_status: string | null;
}

const REVIEW_SELECT = `
  SELECT r.id, r.venue_id, v.name AS venue_name, v.slug AS venue_slug, r.user_id,
         coalesce(nullif(u.display_name, ''), 'Parent') AS author_name,
         r.overall_rating, r.comment, r.status, r.moderation_reason, r.created_at,
         (SELECT count(*)::int FROM reports rp
           WHERE rp.target_type = 'review' AND rp.target_id = r.id) AS report_count,
         coalesce((
           SELECT json_agg(json_build_object('id', p.id, 'url', p.url, 'status', p.status,
                                             'createdAt', p.created_at)
                           ORDER BY p.position, p.created_at)
           FROM review_photos p WHERE p.review_id = r.id
         ), '[]'::json) AS photos
  FROM reviews r
  JOIN venues v ON v.id = r.venue_id
  JOIN users u ON u.id = r.user_id
`;

const PHOTO_SELECT = `
  SELECT p.id, p.review_id, v.name AS venue_name, v.slug AS venue_slug, p.url, p.status, p.created_at
  FROM review_photos p
  JOIN reviews r ON r.id = p.review_id AND r.status <> 'removed'
  JOIN venues v ON v.id = r.venue_id
`;

const VENUE_SELECT = `
  SELECT v.id, v.slug, v.name, v.city, v.district, v.venue_type, v.status, v.owner_user_id,
         u.display_name AS owner_display_name, v.created_at, v.updated_at
  FROM venues v
  LEFT JOIN users u ON u.id = v.owner_user_id
`;

const REPORT_SELECT = `
  SELECT rp.id, rp.target_type, rp.target_id, rp.reason, rp.details, rp.status, rp.reporter_id,
         rp.created_at,
         rr.comment AS review_comment, rr.status AS review_status,
         rv.name AS review_venue_name, rv.slug AS review_venue_slug,
         pp.url AS photo_url, pp.status AS photo_status,
         pv.name AS photo_venue_name, pv.slug AS photo_venue_slug,
         vv.name AS venue_name, vv.slug AS venue_slug, vv.status AS venue_status
  FROM reports rp
  LEFT JOIN reviews rr ON rp.target_type = 'review' AND rr.id = rp.target_id
  LEFT JOIN venues rv ON rv.id = rr.venue_id
  LEFT JOIN review_photos pp ON rp.target_type = 'photo' AND pp.id = rp.target_id
  LEFT JOIN reviews pr ON pr.id = pp.review_id
  LEFT JOIN venues pv ON pv.id = pr.venue_id
  LEFT JOIN venues vv ON rp.target_type = 'venue' AND vv.id = rp.target_id
`;

const REPORT_TARGETS = "rp.target_type IN ('review', 'photo', 'venue')";

const VENUE_DECISION_STATUS = {
  publish: 'published',
  // 'reject' sends the venue back to `draft`: it leaves the moderation queue and stays
  // visible only to its owner (and admins). `venues.status` has no 'rejected' value.
  reject: 'draft',
  suspend: 'suspended',
} as const;

function toAdminPhoto(row: AdminPhotoRow) {
  return {
    id: row.id,
    reviewId: row.review_id,
    venueName: row.venue_name,
    venueSlug: row.venue_slug,
    // The review-photos bucket is public, so the stored URL is directly viewable.
    url: row.url,
    status: row.status,
    createdAt: row.created_at,
  };
}

function toAdminReview(row: AdminReviewRow) {
  return {
    id: row.id,
    venueId: row.venue_id,
    venueName: row.venue_name,
    venueSlug: row.venue_slug,
    userId: row.user_id,
    authorName: row.author_name,
    overallRating: row.overall_rating,
    comment: row.comment,
    photos: row.photos.map((photo) => ({
      id: photo.id,
      reviewId: row.id,
      venueName: row.venue_name,
      venueSlug: row.venue_slug,
      url: photo.url,
      status: photo.status,
      createdAt: photo.createdAt,
    })),
    status: row.status,
    moderationReason: row.moderation_reason,
    reportCount: row.report_count,
    createdAt: row.created_at,
  };
}

function toAdminVenue(row: AdminVenueRow) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: row.city,
    district: row.district,
    venueType: row.venue_type,
    status: row.status,
    ownerUserId: row.owner_user_id,
    ownerDisplayName: row.owner_display_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const excerpt = (text: string | null) =>
  text ? (text.length > 120 ? `${text.slice(0, 117)}...` : text) : '(no comment)';

/** Web page of a venue (relative); the web app owns the route. */
const venuePath = (slug: string) => `/mekan/${slug}`;

function toAdminReport(row: AdminReportRow) {
  let target: { title: string; url: string | null; status: string } | null = null;
  if (row.target_type === 'review' && row.review_status !== null) {
    target = {
      title: `${row.review_venue_name}: ${excerpt(row.review_comment)}`,
      url: row.review_venue_slug ? venuePath(row.review_venue_slug) : null,
      status: row.review_status,
    };
  } else if (row.target_type === 'photo' && row.photo_status !== null) {
    target = {
      title: `${row.photo_venue_name ?? ''} (photo)`.trim(),
      url: row.photo_url,
      status: row.photo_status,
    };
  } else if (row.target_type === 'venue' && row.venue_status !== null) {
    target = {
      title: row.venue_name ?? '',
      url: row.venue_slug ? venuePath(row.venue_slug) : null,
      status: row.venue_status,
    };
  }
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    reporterId: row.reporter_id,
    createdAt: row.created_at,
    target,
  };
}

/** Moderation queues are worked oldest-first; history lists show the newest first. */
const order = (column: string, queue: boolean) => `${column} ${queue ? 'ASC' : 'DESC'}`;

@Injectable()
export class AdminService {
  constructor(
    private readonly db: DatabaseService,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  private paginated<T>(items: T[], total: number, page: number, limit: number) {
    return { items, page, limit, total, hasMore: (page - 1) * limit + items.length < total };
  }

  private async audit(
    client: Queryable,
    adminId: string,
    targetType: 'review' | 'photo' | 'venue' | 'report' | 'user',
    targetId: string,
    action: string,
    note?: string | null,
  ): Promise<void> {
    await client.query(
      `INSERT INTO moderation_actions (admin_id, target_type, target_id, action, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [adminId, targetType, targetId, action, note ?? null],
    );
  }

  /** Best-effort: a failed storage delete is logged by SupabaseAdminService; the DB state is authoritative. */
  private async removeStorageObjects(paths: string[]): Promise<void> {
    if (paths.length > 0) {
      await this.supabaseAdmin.removeObjects(REVIEW_PHOTO_BUCKET, paths);
    }
  }

  async summary() {
    const { rows } = await this.db.query<{
      pending_reviews: number;
      pending_photos: number;
      pending_venues: number;
      open_reports: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM reviews WHERE status = 'pending') AS pending_reviews,
         (SELECT count(*)::int FROM review_photos p
            JOIN reviews r ON r.id = p.review_id AND r.status <> 'removed'
           WHERE p.status = 'pending') AS pending_photos,
         (SELECT count(*)::int FROM venues WHERE status = 'pending') AS pending_venues,
         (SELECT count(*)::int FROM reports rp
           WHERE ${REPORT_TARGETS} AND rp.status IN ('open', 'reviewing')) AS open_reports`,
    );
    return {
      pendingReviews: rows[0].pending_reviews,
      pendingPhotos: rows[0].pending_photos,
      pendingVenues: rows[0].pending_venues,
      openReports: rows[0].open_reports,
    };
  }

  // ── Reviews ────────────────────────────────────────────────────────

  async listReviews(status: string, page: number, limit: number) {
    const [items, count] = await Promise.all([
      this.db.query<AdminReviewRow>(
        `${REVIEW_SELECT} WHERE r.status = $1
         ORDER BY ${order('r.created_at', status === 'pending')} LIMIT $2 OFFSET $3`,
        [status, limit, (page - 1) * limit],
      ),
      this.db.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM reviews WHERE status = $1',
        [status],
      ),
    ]);
    return this.paginated(items.rows.map(toAdminReview), count.rows[0]?.total ?? 0, page, limit);
  }

  private async getReview(id: string) {
    const { rows } = await this.db.query<AdminReviewRow>(`${REVIEW_SELECT} WHERE r.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Review not found.');
    return toAdminReview(rows[0]);
  }

  /** approve → published, reject → rejected. Venue rating aggregates follow via reviews_rating_trigger. */
  async decideReview(
    admin: AuthenticatedUser,
    id: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    await this.db.transaction(async (client) => {
      const updated = await client.query(
        "UPDATE reviews SET status = $2 WHERE id = $1 AND status <> 'removed' RETURNING id",
        [id, decision === 'approve' ? 'published' : 'rejected'],
      );
      if (!updated.rowCount) throw new NotFoundException('Review not found.');
      await this.audit(client, admin.id, 'review', id, decision, note);
    });
    return this.getReview(id);
  }

  // ── Photos ─────────────────────────────────────────────────────────

  async listPhotos(status: string, page: number, limit: number) {
    const [items, count] = await Promise.all([
      this.db.query<AdminPhotoRow>(
        `${PHOTO_SELECT} WHERE p.status = $1
         ORDER BY ${order('p.created_at', status === 'pending')} LIMIT $2 OFFSET $3`,
        [status, limit, (page - 1) * limit],
      ),
      this.db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM review_photos p
         JOIN reviews r ON r.id = p.review_id AND r.status <> 'removed'
         WHERE p.status = $1`,
        [status],
      ),
    ]);
    return this.paginated(items.rows.map(toAdminPhoto), count.rows[0]?.total ?? 0, page, limit);
  }

  private async getPhoto(id: string) {
    const { rows } = await this.db.query<AdminPhotoRow>(`${PHOTO_SELECT} WHERE p.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Photo not found.');
    return toAdminPhoto(rows[0]);
  }

  /**
   * approve → approved (public). reject → rejected and the storage object is deleted.
   * Rejecting an already rejected photo retries the storage delete. A rejected
   * photo's object is gone, so it cannot be approved again (409 `photo_rejected`).
   */
  async decidePhoto(
    admin: AuthenticatedUser,
    id: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    const storagePath = await this.db.transaction(async (client) => {
      const current = await client.query<{ status: string; storage_path: string }>(
        `SELECT p.status, p.storage_path FROM review_photos p
         JOIN reviews r ON r.id = p.review_id AND r.status <> 'removed'
         WHERE p.id = $1 FOR UPDATE OF p`,
        [id],
      );
      const photo = current.rows[0];
      if (!photo) throw new NotFoundException('Photo not found.');
      if (decision === 'approve' && photo.status === 'rejected') {
        throw new ConflictException({
          message: 'A rejected photo has been deleted and cannot be approved.',
          error: 'Conflict',
          code: 'photo_rejected',
        });
      }
      await client.query('UPDATE review_photos SET status = $2 WHERE id = $1', [
        id,
        decision === 'approve' ? 'approved' : 'rejected',
      ]);
      await this.audit(client, admin.id, 'photo', id, decision, note);
      return decision === 'reject' ? photo.storage_path : null;
    });
    if (storagePath) await this.removeStorageObjects([storagePath]);
    return this.getPhoto(id);
  }

  // ── Venues ─────────────────────────────────────────────────────────

  async listVenues(status: string, page: number, limit: number) {
    const [items, count] = await Promise.all([
      this.db.query<AdminVenueRow>(
        `${VENUE_SELECT} WHERE v.status = $1
         ORDER BY ${order('v.created_at', status === 'pending')} LIMIT $2 OFFSET $3`,
        [status, limit, (page - 1) * limit],
      ),
      this.db.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM venues WHERE status = $1',
        [status],
      ),
    ]);
    return this.paginated(items.rows.map(toAdminVenue), count.rows[0]?.total ?? 0, page, limit);
  }

  private async getVenue(id: string) {
    const { rows } = await this.db.query<AdminVenueRow>(`${VENUE_SELECT} WHERE v.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Venue not found.');
    return toAdminVenue(rows[0]);
  }

  /** publish → published, suspend → suspended, reject → draft (back to the owner). */
  async decideVenue(
    admin: AuthenticatedUser,
    id: string,
    decision: 'publish' | 'reject' | 'suspend',
    note?: string,
  ) {
    await this.db.transaction(async (client) => {
      const updated = await client.query('UPDATE venues SET status = $2 WHERE id = $1 RETURNING id', [
        id,
        VENUE_DECISION_STATUS[decision],
      ]);
      if (!updated.rowCount) throw new NotFoundException('Venue not found.');
      await this.audit(client, admin.id, 'venue', id, decision, note);
    });
    return this.getVenue(id);
  }

  // ── Reports ────────────────────────────────────────────────────────

  async listReports(status: string, page: number, limit: number) {
    // 'reviewing' is not part of the admin contract; it counts as open.
    const statuses = status === 'open' ? ['open', 'reviewing'] : [status];
    const [items, count] = await Promise.all([
      this.db.query<AdminReportRow>(
        `${REPORT_SELECT} WHERE ${REPORT_TARGETS} AND rp.status = ANY($1::text[])
         ORDER BY ${order('rp.created_at', status === 'open')} LIMIT $2 OFFSET $3`,
        [statuses, limit, (page - 1) * limit],
      ),
      this.db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM reports rp
         WHERE ${REPORT_TARGETS} AND rp.status = ANY($1::text[])`,
        [statuses],
      ),
    ]);
    return this.paginated(items.rows.map(toAdminReport), count.rows[0]?.total ?? 0, page, limit);
  }

  private async getReport(id: string) {
    const { rows } = await this.db.query<AdminReportRow>(`${REPORT_SELECT} WHERE rp.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Report not found.');
    return toAdminReport(rows[0]);
  }

  /**
   * dismiss: only this report is closed (`dismissed`).
   * remove_content: the target is taken down (review → rejected, photo → rejected and its
   * storage object deleted, venue → suspended) and every open report on the same target is
   * `resolved`. A target that no longer exists just closes the reports.
   */
  async resolveReport(
    admin: AuthenticatedUser,
    id: string,
    action: 'dismiss' | 'remove_content',
    note?: string,
  ) {
    const photoPaths = await this.db.transaction(async (client) => {
      const found = await client.query<{ target_type: TargetType; target_id: string; status: string }>(
        `SELECT target_type, target_id, status FROM reports rp
         WHERE rp.id = $1 AND ${REPORT_TARGETS} FOR UPDATE`,
        [id],
      );
      const report = found.rows[0];
      if (!report) throw new NotFoundException('Report not found.');
      if (report.status === 'resolved' || report.status === 'dismissed') {
        throw new ConflictException({
          message: 'This report is already closed.',
          error: 'Conflict',
          code: 'report_closed',
        });
      }

      if (action === 'dismiss') {
        await client.query(
          "UPDATE reports SET status = 'dismissed', resolved_at = now() WHERE id = $1",
          [id],
        );
        await this.audit(client, admin.id, 'report', id, 'dismiss', note);
        return [];
      }

      const paths: string[] = [];
      if (report.target_type === 'review') {
        await client.query("UPDATE reviews SET status = 'rejected' WHERE id = $1 AND status <> 'removed'", [
          report.target_id,
        ]);
      } else if (report.target_type === 'photo') {
        const photo = await client.query<{ storage_path: string }>(
          "UPDATE review_photos SET status = 'rejected' WHERE id = $1 RETURNING storage_path",
          [report.target_id],
        );
        paths.push(...photo.rows.map((row) => row.storage_path));
      } else {
        await client.query("UPDATE venues SET status = 'suspended' WHERE id = $1", [report.target_id]);
      }
      await this.audit(client, admin.id, report.target_type, report.target_id, 'remove_content', note);

      const closed = await client.query<{ id: string }>(
        `UPDATE reports SET status = 'resolved', resolved_at = now()
         WHERE target_type = $1 AND target_id = $2 AND status IN ('open', 'reviewing')
         RETURNING id`,
        [report.target_type, report.target_id],
      );
      for (const row of closed.rows) {
        await this.audit(client, admin.id, 'report', row.id, 'remove_content', note);
      }
      return paths;
    });
    await this.removeStorageObjects(photoPaths);
    return this.getReport(id);
  }

  // ── Users ──────────────────────────────────────────────────────────

  /** An admin cannot change their own role: that would let the last admin lock everyone out. */
  async setRole(admin: AuthenticatedUser, userId: string, role: 'parent' | 'venue_owner' | 'admin') {
    if (userId === admin.id) {
      throw new ForbiddenException({
        message: 'You cannot change your own role.',
        error: 'Forbidden',
        code: 'cannot_change_own_role',
      });
    }
    return this.db.transaction(async (client) => {
      const updated = await client.query<{
        id: string;
        email: string;
        display_name: string | null;
        role: string;
      }>(
        `UPDATE users SET role = $2
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING id, email, display_name, role`,
        [userId, role],
      );
      const user = updated.rows[0];
      if (!user) throw new NotFoundException('User not found.');
      await this.audit(client, admin.id, 'user', userId, `set_role:${role}`);
      return { id: user.id, email: user.email, displayName: user.display_name, role: user.role };
    });
  }
}
