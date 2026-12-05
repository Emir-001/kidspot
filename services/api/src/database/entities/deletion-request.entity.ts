import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * `deletion_requests` (migrations 002 + 013). `user_id` is a plain UUID on
 * purpose (no FK, no relation): the row must survive the hard delete of the
 * user as the audit record of the erasure.
 */
@Entity({ name: 'deletion_requests' })
@Index('deletion_requests_due_idx', ['scheduledFor'], { where: 'processed_at IS NULL' })
export class DeletionRequest {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'deletion_requests_pkey' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'requested_at', type: 'timestamptz', default: () => 'now()' })
  requestedAt!: Date;

  // Migration: now() + INTERVAL '30 days'. TypeORM strips ::casts when it reads a DB
  // default, so the cast-free (equivalent) form is what compares equal in db:check-entities.
  @Column({ name: 'scheduled_for', type: 'timestamptz', default: () => "(now() + '30 days')" })
  scheduledFor!: Date;

  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt!: Date | null;

  @Column({ type: 'integer', default: 0 })
  attempts!: number;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError!: string | null;

  @Column({ name: 'last_attempt_at', type: 'timestamptz', nullable: true })
  lastAttemptAt!: Date | null;
}
