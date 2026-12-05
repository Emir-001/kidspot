import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import type { User } from './user.entity';

/**
 * `moderation_actions` (migration 012): audit trail of every moderator decision.
 * `admin_id` is NULL for CLI actions and after the admin's account is purged.
 */
@Entity({ name: 'moderation_actions' })
// (target_type, target_id, created_at DESC) / (created_at DESC): DESC not expressible.
@Index('moderation_actions_target_idx', { synchronize: false })
@Index('moderation_actions_created_idx', { synchronize: false })
@Check(
  'moderation_actions_target_type_check',
  `target_type IN ('review', 'photo', 'venue', 'report', 'user')`,
)
export class ModerationAction {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'moderation_actions_pkey' })
  id!: string;

  @Column({ name: 'admin_id', type: 'uuid', nullable: true })
  adminId!: string | null;

  @ManyToOne('User', { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'admin_id', foreignKeyConstraintName: 'moderation_actions_admin_id_fkey' })
  admin?: Relation<User> | null;

  @Column({ name: 'target_type', type: 'text' })
  targetType!: string;

  @Column({ name: 'target_id', type: 'uuid' })
  targetId!: string;

  @Column({ type: 'text' })
  action!: string;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
