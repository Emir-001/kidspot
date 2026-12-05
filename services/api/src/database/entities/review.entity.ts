import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';
import type { ReviewHelpful } from './review-helpful.entity';
import type { ReviewPhoto } from './review-photo.entity';
import type { User } from './user.entity';
import type { Venue } from './venue.entity';

/**
 * `reviews` (migrations 004, 008, 009, 011, 012). One review per user per venue
 * (`reviews_venue_user_key`). `updated_at` is maintained by `reviews_touch_trigger`;
 * every INSERT/UPDATE/DELETE recomputes the venue aggregates via `reviews_rating_trigger`.
 */
@Entity({ name: 'reviews' })
@Unique('reviews_venue_user_key', ['venueId', 'userId'])
@Index('reviews_pending_idx', ['createdAt'], { where: "status = 'pending'::text" })
// (venue_id, created_at DESC) WHERE published / (user_id, created_at DESC): DESC not expressible.
@Index('reviews_venue_idx', { synchronize: false })
@Index('reviews_user_idx', { synchronize: false })
@Check('reviews_overall_rating_check', 'overall_rating BETWEEN 1 AND 5')
@Check('reviews_cleanliness_rating_check', 'cleanliness_rating BETWEEN 1 AND 5')
@Check('reviews_fun_rating_check', 'fun_rating BETWEEN 1 AND 5')
@Check('reviews_safety_rating_check', 'safety_rating BETWEEN 1 AND 5')
@Check('reviews_comment_check', 'comment IS NULL OR char_length(comment) BETWEEN 20 AND 4000')
@Check('reviews_status_check', `status IN ('pending', 'published', 'rejected', 'removed')`)
@Check('reviews_moderation_reason_check', `moderation_reason IN ('link', 'contact', 'profanity')`)
export class Review {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'reviews_pkey' })
  id!: string;

  @Column({ name: 'venue_id', type: 'uuid' })
  venueId!: string;

  @ManyToOne('Venue', (venue: Venue) => venue.reviews, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'venue_id', foreignKeyConstraintName: 'reviews_venue_id_fkey' })
  venue?: Relation<Venue>;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne('User', (user: User) => user.reviews, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'reviews_user_id_fkey' })
  user?: Relation<User>;

  @Column({ name: 'overall_rating', type: 'smallint' })
  overallRating!: number;

  @Column({ name: 'cleanliness_rating', type: 'smallint', nullable: true })
  cleanlinessRating!: number | null;

  @Column({ name: 'fun_rating', type: 'smallint', nullable: true })
  funRating!: number | null;

  @Column({ name: 'safety_rating', type: 'smallint', nullable: true })
  safetyRating!: number | null;

  @Column({ type: 'text', nullable: true })
  comment!: string | null;

  /** Legacy, no longer read or written (source of truth: review_photos, migration 011). */
  @Column({
    type: 'text',
    array: true,
    default: () => "'{}'",
    comment: 'DEPRECATED legacy copy; the source of truth is review_photos (migration 011).',
  })
  photos!: string[];

  @Column({ name: 'visit_date', type: 'date', nullable: true })
  visitDate!: string | null;

  @Column({ name: 'helpful_count', type: 'integer', default: 0 })
  helpfulCount!: number;

  @Column({ type: 'text', default: 'published' })
  status!: string;

  // Migration: (date_trunc('month', now())::date). TypeORM strips ::casts when it reads a DB
  // default; the cast-free form is equivalent here (assignment cast to the DATE column).
  @Column({ name: 'review_month', type: 'date', default: () => "(date_trunc('month', now()))" })
  reviewMonth!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;

  @Column({ name: 'moderation_reason', type: 'text', nullable: true })
  moderationReason!: string | null;

  @OneToMany('ReviewPhoto', (photo: ReviewPhoto) => photo.review)
  photoItems?: Relation<ReviewPhoto>[];

  @OneToMany('ReviewHelpful', (vote: ReviewHelpful) => vote.review)
  helpfulVotes?: Relation<ReviewHelpful>[];
}
