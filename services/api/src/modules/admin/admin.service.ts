import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, type SelectQueryBuilder } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import {
  ModerationAction,
  Report,
  Review,
  ReviewPhoto,
  User,
  Venue,
} from '../../database/entities';
import { selectAs } from '../../database/select-as';
import { SupabaseAdminService } from '../auth/supabase-admin.service';
import { REVIEW_PHOTO_BUCKET } from '../uploads/review-photo-url';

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

/** Report targets the admin UI handles ('user' reports are not part of it yet). */
const REPORT_TARGETS: TargetType[] = ['review', 'photo', 'venue'];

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
const order = (queue: boolean): 'ASC' | 'DESC' => (queue ? 'ASC' : 'DESC');

@Injectable()
export class AdminService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly supabaseAdmin: SupabaseAdminService,
  ) {}

  private paginated<T>(items: T[], total: number, page: number, limit: number) {
    return { items, page, limit, total, hasMore: (page - 1) * limit + items.length < total };
  }

  /** Audit row, written in the same transaction as the decision it records. */
  private async audit(
    manager: EntityManager,
    adminId: string,
    targetType: 'review' | 'photo' | 'venue' | 'report' | 'user',
    targetId: string,
    action: string,
    note?: string | null,
  ): Promise<void> {
    await manager.insert(ModerationAction, { adminId, targetType, targetId, action, note: note ?? null });
  }

  /** Best-effort: a failed storage delete is logged by SupabaseAdminService; the DB state is authoritative. */
  private async removeStorageObjects(paths: string[]): Promise<void> {
    if (paths.length > 0) {
      await this.supabaseAdmin.removeObjects(REVIEW_PHOTO_BUCKET, paths);
    }
  }

  /** Photos of reviews that are not `removed` (their author deleted the account). */
  private photoQuery(): SelectQueryBuilder<ReviewPhoto> {
    return this.dataSource
      .getRepository(ReviewPhoto)
      .createQueryBuilder('p')
      .innerJoin('p.review', 'r', 'r.status <> :removed', { removed: 'removed' });
  }

  async summary() {
    const [pendingReviews, pendingPhotos, pendingVenues, openReports] = await Promise.all([
      this.dataSource.getRepository(Review).countBy({ status: 'pending' }),
      this.photoQuery().where('p.status = :status', { status: 'pending' }).getCount(),
      this.dataSource.getRepository(Venue).countBy({ status: 'pending' }),
      this.dataSource.getRepository(Report).countBy({
        targetType: In(REPORT_TARGETS),
        status: In(['open', 'reviewing']),
      }),
    ]);
    return { pendingReviews, pendingPhotos, pendingVenues, openReports };
  }

  // ── Reviews ────────────────────────────────────────────────────────

  /** Reviews with venue, author, report count and every photo (any status). */
  private async loadReviews(
    configure: (qb: SelectQueryBuilder<Review>) => SelectQueryBuilder<Review>,
  ): Promise<AdminReviewRow[]> {
    const qb = this.dataSource
      .getRepository(Review)
      .createQueryBuilder('r')
      .innerJoin('r.venue', 'v')
      .innerJoin('r.user', 'u');
    const reportCount = qb
      .subQuery()
      .select('COUNT(*)::int')
      .from(Report, 'rp')
      .where('rp.target_type = :reviewTarget')
      .andWhere('rp.target_id = r.id')
      .getQuery();
    selectAs(qb, {
      id: 'r.id',
      venue_id: 'r.venueId',
      venue_name: 'v.name',
      venue_slug: 'v.slug',
      user_id: 'r.userId',
      display_name: 'u.displayName',
      overall_rating: 'r.overallRating',
      comment: 'r.comment',
      status: 'r.status',
      moderation_reason: 'r.moderationReason',
      created_at: 'r.createdAt',
      report_count: reportCount,
    }).setParameter('reviewTarget', 'review');

    const rows = await configure(qb).getRawMany<Omit<AdminReviewRow, 'photos' | 'author_name'> & {
      display_name: string | null;
    }>();
    if (rows.length === 0) return [];

    const photos = await this.dataSource
      .getRepository(ReviewPhoto)
      .createQueryBuilder('p')
      .select('p.id', 'id')
      .addSelect('p.reviewId', 'review_id')
      .addSelect('p.url', 'url')
      .addSelect('p.status', 'status')
      // JSON text of the timestamp (as the API has always returned it, incl. microseconds).
      .addSelect('to_json(p.createdAt)', 'created_at')
      .where('p.reviewId IN (:...reviewIds)', { reviewIds: rows.map((row) => row.id) })
      .orderBy('p.position', 'ASC')
      .addOrderBy('p.createdAt', 'ASC')
      .getRawMany<{ id: string; review_id: string; url: string; status: string; created_at: string }>();

    return rows.map(({ display_name, ...row }) => ({
      ...row,
      author_name: display_name || 'Parent',
      photos: photos
        .filter((photo) => photo.review_id === row.id)
        .map((photo) => ({ id: photo.id, url: photo.url, status: photo.status, createdAt: photo.created_at })),
    }));
  }

  async listReviews(status: string, page: number, limit: number) {
    const [rows, total] = await Promise.all([
      this.loadReviews((qb) =>
        qb
          .where('r.status = :status', { status })
          .orderBy('r.createdAt', order(status === 'pending'))
          .limit(limit)
          .offset((page - 1) * limit),
      ),
      this.dataSource.getRepository(Review).countBy({ status }),
    ]);
    return this.paginated(rows.map(toAdminReview), total, page, limit);
  }

  private async getReview(id: string) {
    const [row] = await this.loadReviews((qb) => qb.where('r.id = :id', { id }));
    if (!row) throw new NotFoundException('Review not found.');
    return toAdminReview(row);
  }

  /** approve → published, reject → rejected. Venue rating aggregates follow via reviews_rating_trigger. */
  async decideReview(
    admin: AuthenticatedUser,
    id: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const updated = await manager.update(
        Review,
        { id, status: Not('removed') },
        { status: decision === 'approve' ? 'published' : 'rejected' },
      );
      if (!updated.affected) throw new NotFoundException('Review not found.');
      await this.audit(manager, admin.id, 'review', id, decision, note);
    });
    return this.getReview(id);
  }

  // ── Photos ─────────────────────────────────────────────────────────

  private photoRows(): SelectQueryBuilder<ReviewPhoto> {
    return selectAs(this.photoQuery().innerJoin('r.venue', 'v'), {
      id: 'p.id',
      review_id: 'p.reviewId',
      venue_name: 'v.name',
      venue_slug: 'v.slug',
      url: 'p.url',
      status: 'p.status',
      created_at: 'p.createdAt',
    });
  }

  async listPhotos(status: string, page: number, limit: number) {
    const [rows, total] = await Promise.all([
      this.photoRows()
        .where('p.status = :status', { status })
        .orderBy('p.createdAt', order(status === 'pending'))
        .limit(limit)
        .offset((page - 1) * limit)
        .getRawMany<AdminPhotoRow>(),
      this.photoQuery().where('p.status = :status', { status }).getCount(),
    ]);
    return this.paginated(rows.map(toAdminPhoto), total, page, limit);
  }

  private async getPhoto(id: string) {
    const row = await this.photoRows().where('p.id = :id', { id }).getRawOne<AdminPhotoRow>();
    if (!row) throw new NotFoundException('Photo not found.');
    return toAdminPhoto(row);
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
    const storagePath = await this.dataSource.transaction(async (manager) => {
      // SELECT ... FOR UPDATE OF p: two admins deciding the same photo are serialised;
      // the second one waits and then sees the first one's status (e.g. 409 photo_rejected).
      const photo = await manager
        .getRepository(ReviewPhoto)
        .createQueryBuilder('p')
        .innerJoin('p.review', 'r', 'r.status <> :removed', { removed: 'removed' })
        .where('p.id = :id', { id })
        .setLock('pessimistic_write', undefined, ['p'])
        .getOne();
      if (!photo) throw new NotFoundException('Photo not found.');
      if (decision === 'approve' && photo.status === 'rejected') {
        throw new ConflictException({
          message: 'A rejected photo has been deleted and cannot be approved.',
          error: 'Conflict',
          code: 'photo_rejected',
        });
      }
      await manager.update(ReviewPhoto, { id }, { status: decision === 'approve' ? 'approved' : 'rejected' });
      await this.audit(manager, admin.id, 'photo', id, decision, note);
      return decision === 'reject' ? photo.storagePath : null;
    });
    if (storagePath) await this.removeStorageObjects([storagePath]);
    return this.getPhoto(id);
  }

  // ── Venues ─────────────────────────────────────────────────────────

  private venueRows(): SelectQueryBuilder<Venue> {
    return selectAs(this.dataSource.getRepository(Venue).createQueryBuilder('v').leftJoin('v.owner', 'u'), {
      id: 'v.id',
      slug: 'v.slug',
      name: 'v.name',
      city: 'v.city',
      district: 'v.district',
      venue_type: 'v.venueType',
      status: 'v.status',
      owner_user_id: 'v.ownerUserId',
      owner_display_name: 'u.displayName',
      created_at: 'v.createdAt',
      updated_at: 'v.updatedAt',
    });
  }

  async listVenues(status: string, page: number, limit: number) {
    const [rows, total] = await Promise.all([
      this.venueRows()
        .where('v.status = :status', { status })
        .orderBy('v.createdAt', order(status === 'pending'))
        .limit(limit)
        .offset((page - 1) * limit)
        .getRawMany<AdminVenueRow>(),
      this.dataSource.getRepository(Venue).countBy({ status }),
    ]);
    return this.paginated(rows.map(toAdminVenue), total, page, limit);
  }

  private async getVenue(id: string) {
    const row = await this.venueRows().where('v.id = :id', { id }).getRawOne<AdminVenueRow>();
    if (!row) throw new NotFoundException('Venue not found.');
    return toAdminVenue(row);
  }

  /** publish → published, suspend → suspended, reject → draft (back to the owner). */
  async decideVenue(
    admin: AuthenticatedUser,
    id: string,
    decision: 'publish' | 'reject' | 'suspend',
    note?: string,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const updated = await manager.update(Venue, { id }, { status: VENUE_DECISION_STATUS[decision] });
      if (!updated.affected) throw new NotFoundException('Venue not found.');
      await this.audit(manager, admin.id, 'venue', id, decision, note);
    });
    return this.getVenue(id);
  }

  // ── Reports ────────────────────────────────────────────────────────

  /** Reports with a summary of their (polymorphic) target: review, photo or venue. */
  private reportRows(): SelectQueryBuilder<Report> {
    const qb = this.dataSource
      .getRepository(Report)
      .createQueryBuilder('rp')
      .leftJoin(Review, 'rr', 'rp.targetType = :reviewTarget AND rr.id = rp.targetId')
      .leftJoin(Venue, 'rv', 'rv.id = rr.venueId')
      .leftJoin(ReviewPhoto, 'pp', 'rp.targetType = :photoTarget AND pp.id = rp.targetId')
      .leftJoin(Review, 'pr', 'pr.id = pp.reviewId')
      .leftJoin(Venue, 'pv', 'pv.id = pr.venueId')
      .leftJoin(Venue, 'vv', 'rp.targetType = :venueTarget AND vv.id = rp.targetId')
      .setParameters({ reviewTarget: 'review', photoTarget: 'photo', venueTarget: 'venue' });
    return selectAs(qb, {
      id: 'rp.id',
      target_type: 'rp.targetType',
      target_id: 'rp.targetId',
      reason: 'rp.reason',
      details: 'rp.details',
      status: 'rp.status',
      reporter_id: 'rp.reporterId',
      created_at: 'rp.createdAt',
      review_comment: 'rr.comment',
      review_status: 'rr.status',
      review_venue_name: 'rv.name',
      review_venue_slug: 'rv.slug',
      photo_url: 'pp.url',
      photo_status: 'pp.status',
      photo_venue_name: 'pv.name',
      photo_venue_slug: 'pv.slug',
      venue_name: 'vv.name',
      venue_slug: 'vv.slug',
      venue_status: 'vv.status',
    });
  }

  async listReports(status: string, page: number, limit: number) {
    // 'reviewing' is not part of the admin contract; it counts as open.
    const statuses = status === 'open' ? ['open', 'reviewing'] : [status];
    const [rows, total] = await Promise.all([
      this.reportRows()
        .where('rp.targetType IN (:...targets)', { targets: REPORT_TARGETS })
        .andWhere('rp.status IN (:...statuses)', { statuses })
        .orderBy('rp.createdAt', order(status === 'open'))
        .limit(limit)
        .offset((page - 1) * limit)
        .getRawMany<AdminReportRow>(),
      this.dataSource.getRepository(Report).countBy({ targetType: In(REPORT_TARGETS), status: In(statuses) }),
    ]);
    return this.paginated(rows.map(toAdminReport), total, page, limit);
  }

  private async getReport(id: string) {
    const row = await this.reportRows().where('rp.id = :id', { id }).getRawOne<AdminReportRow>();
    if (!row) throw new NotFoundException('Report not found.');
    return toAdminReport(row);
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
    const photoPaths = await this.dataSource.transaction(async (manager) => {
      // SELECT ... FOR UPDATE: a second admin resolving the same report waits for this
      // transaction, then sees it closed and gets 409 report_closed (no double action/audit).
      const report = await manager
        .getRepository(Report)
        .createQueryBuilder('rp')
        .where('rp.id = :id', { id })
        .andWhere('rp.targetType IN (:...targets)', { targets: REPORT_TARGETS })
        .setLock('pessimistic_write')
        .getOne();
      if (!report) throw new NotFoundException('Report not found.');
      if (report.status === 'resolved' || report.status === 'dismissed') {
        throw new ConflictException({
          message: 'This report is already closed.',
          error: 'Conflict',
          code: 'report_closed',
        });
      }
      const targetType = report.targetType as TargetType;

      if (action === 'dismiss') {
        await manager.update(Report, { id }, { status: 'dismissed', resolvedAt: () => 'now()' });
        await this.audit(manager, admin.id, 'report', id, 'dismiss', note);
        return [];
      }

      const paths: string[] = [];
      if (targetType === 'review') {
        await manager.update(Review, { id: report.targetId, status: Not('removed') }, { status: 'rejected' });
      } else if (targetType === 'photo') {
        const photo = await manager
          .createQueryBuilder()
          .update(ReviewPhoto)
          .set({ status: 'rejected' })
          .where('id = :id', { id: report.targetId })
          .returning(['storagePath'])
          .execute();
        paths.push(...(photo.raw as Array<{ storage_path: string }>).map((row) => row.storage_path));
      } else {
        await manager.update(Venue, { id: report.targetId }, { status: 'suspended' });
      }
      await this.audit(manager, admin.id, targetType, report.targetId, 'remove_content', note);

      const closed = await manager
        .createQueryBuilder()
        .update(Report)
        .set({ status: 'resolved', resolvedAt: () => 'now()' })
        .where('target_type = :targetType AND target_id = :targetId', {
          targetType,
          targetId: report.targetId,
        })
        .andWhere('status IN (:...open)', { open: ['open', 'reviewing'] })
        .returning(['id'])
        .execute();
      for (const row of closed.raw as Array<{ id: string }>) {
        await this.audit(manager, admin.id, 'report', row.id, 'remove_content', note);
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
    return this.dataSource.transaction(async (manager) => {
      const updated = await manager
        .createQueryBuilder()
        .update(User)
        .set({ role })
        .where('id = :userId AND deleted_at IS NULL', { userId })
        .returning(['id', 'email', 'displayName', 'role'])
        .execute();
      const user = (
        updated.raw as Array<{ id: string; email: string; display_name: string | null; role: string }>
      )[0];
      if (!user) throw new NotFoundException('User not found.');
      await this.audit(manager, admin.id, 'user', userId, `set_role:${role}`);
      return { id: user.id, email: user.email, displayName: user.display_name, role: user.role };
    });
  }
}
