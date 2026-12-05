import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';
import type { Review } from './review.entity';
import type { User } from './user.entity';

/** `review_photos` (migration 011): per-photo moderation state. */
@Entity({ name: 'review_photos' })
@Unique('review_photos_review_id_url_key', ['reviewId', 'url'])
@Index('review_photos_review_idx', ['reviewId', 'position'])
@Index('review_photos_pending_idx', ['createdAt'], { where: "status = 'pending'::text" })
@Check('review_photos_status_check', `status IN ('pending', 'approved', 'rejected')`)
export class ReviewPhoto {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'review_photos_pkey' })
  id!: string;

  @Column({ name: 'review_id', type: 'uuid' })
  reviewId!: string;

  @ManyToOne('Review', (review: Review) => review.photoItems, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'review_id', foreignKeyConstraintName: 'review_photos_review_id_fkey' })
  review?: Relation<Review>;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne('User', { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'review_photos_user_id_fkey' })
  user?: Relation<User>;

  /** Object path inside the review-photos bucket: <userId>/<venueId>/<uuid>.<ext> */
  @Column({ name: 'storage_path', type: 'text' })
  storagePath!: string;

  @Column({ type: 'text' })
  url!: string;

  @Column({ type: 'smallint', default: 0 })
  position!: number;

  @Column({ type: 'text', default: 'pending' })
  status!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
