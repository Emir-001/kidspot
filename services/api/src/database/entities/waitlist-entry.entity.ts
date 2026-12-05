import { Check, Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

/** `waitlist` (migration 006): rows only exist with explicit consent. */
@Entity({ name: 'waitlist' })
@Unique('waitlist_email_key', ['email'])
@Check('waitlist_email_check', 'char_length(email) <= 254')
@Check('waitlist_consent_check', 'consent = TRUE')
export class WaitlistEntry {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'waitlist_pkey' })
  id!: string;

  @Column({ type: 'citext' })
  email!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city!: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  locale!: string | null;

  @Column({ type: 'boolean' })
  consent!: boolean;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
