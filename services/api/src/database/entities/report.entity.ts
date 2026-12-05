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
import type { User } from './user.entity';

/**
 * `reports` (migrations 004, 010, 012). `target_id` is polymorphic (review,
 * venue, photo or user, by `target_type`), so it has no FK and no relation.
 * `reports_reporter_target_key`: one report per reporter per target.
 */
@Entity({ name: 'reports' })
@Unique('reports_reporter_target_key', ['reporterId', 'targetType', 'targetId'])
@Index('reports_status_idx', ['status', 'createdAt'])
@Index('reports_target_idx', ['targetType', 'targetId'])
@Check('reports_target_type_check', `target_type IN ('review', 'venue', 'photo', 'user')`)
@Check('reports_reason_check', `reason IN ('spam', 'offensive', 'child_safety', 'inaccurate', 'other')`)
@Check('reports_status_check', `status IN ('open', 'reviewing', 'resolved', 'dismissed')`)
export class Report {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'reports_pkey' })
  id!: string;

  @Column({ name: 'reporter_id', type: 'uuid', nullable: true })
  reporterId!: string | null;

  @ManyToOne('User', { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reporter_id', foreignKeyConstraintName: 'reports_reporter_id_fkey' })
  reporter?: Relation<User> | null;

  @Column({ name: 'target_type', type: 'text' })
  targetType!: string;

  @Column({ name: 'target_id', type: 'uuid' })
  targetId!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'text', nullable: true })
  details!: string | null;

  @Column({ type: 'text', default: 'open' })
  status!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;
}
