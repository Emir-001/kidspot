import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm';
import type { Review } from './review.entity';
import type { User } from './user.entity';

/**
 * `review_helpful` (migration 004): one "helpful" vote per user per review.
 * The composite primary key is what makes concurrent double votes impossible.
 */
@Entity({ name: 'review_helpful' })
export class ReviewHelpful {
  @PrimaryColumn({ name: 'review_id', type: 'uuid', primaryKeyConstraintName: 'review_helpful_pkey' })
  reviewId!: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid', primaryKeyConstraintName: 'review_helpful_pkey' })
  userId!: string;

  @ManyToOne('Review', (review: Review) => review.helpfulVotes, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'review_id', foreignKeyConstraintName: 'review_helpful_review_id_fkey' })
  review?: Relation<Review>;

  @ManyToOne('User', { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'review_helpful_user_id_fkey' })
  user?: Relation<User>;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
