import { Check, Column, Entity, Index, OneToMany, PrimaryColumn, Unique, type Relation } from 'typeorm';
import type { ConsentRecord } from './consent-record.entity';
import type { Review } from './review.entity';

/**
 * `users` (migration 002). `id` mirrors Supabase `auth.users.id`, so it is not
 * generated here. `updated_at` is maintained by the `users_touch_trigger`.
 */
@Entity({ name: 'users' })
@Unique('users_email_key', ['email'])
@Index('users_email_idx', ['email'])
@Index('users_active_idx', ['id'], { where: 'deleted_at IS NULL' })
@Check('users_role_check', `role IN ('parent', 'venue_owner', 'admin')`)
@Check('users_birth_year_check', 'birth_year BETWEEN 1900 AND 2100')
@Check(
  'users_parental_consent_check',
  `parental_consent IN ('not_required', 'pending', 'granted', 'revoked')`,
)
export class User {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'users_pkey' })
  id!: string;

  @Column({ type: 'citext' })
  email!: string;

  @Column({ name: 'display_name', type: 'varchar', length: 80, nullable: true })
  displayName!: string | null;

  @Column({ type: 'text', default: 'parent' })
  role!: string;

  @Column({ type: 'varchar', length: 10, default: 'en' })
  locale!: string;

  @Column({ name: 'birth_year', type: 'smallint', nullable: true })
  birthYear!: number | null;

  @Column({ name: 'age_verified', type: 'boolean', default: false })
  ageVerified!: boolean;

  @Column({ name: 'parental_consent', type: 'text', default: 'not_required' })
  parentalConsent!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @OneToMany('Review', (review: Review) => review.user)
  reviews?: Relation<Review>[];

  @OneToMany('ConsentRecord', (consent: ConsentRecord) => consent.user)
  consents?: Relation<ConsentRecord>[];
}
