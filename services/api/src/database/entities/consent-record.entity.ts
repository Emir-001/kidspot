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

/** `consent_records` (migration 002): append-only audit trail of age gate / consents. */
@Entity({ name: 'consent_records' })
// Real index is (user_id, created_at DESC); TypeORM cannot express the DESC order.
@Index('consent_records_user_idx', { synchronize: false })
@Check(
  'consent_records_consent_type_check',
  `consent_type IN ('terms', 'privacy', 'parental', 'marketing')`,
)
export class ConsentRecord {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'consent_records_pkey' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne('User', (user: User) => user.consents, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'consent_records_user_id_fkey' })
  user?: Relation<User>;

  @Column({ name: 'consent_type', type: 'text' })
  consentType!: string;

  @Column({ type: 'boolean' })
  granted!: boolean;

  @Column({ name: 'policy_version', type: 'varchar', length: 20 })
  policyVersion!: string;

  @Column({ name: 'ip_address', type: 'inet', nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
