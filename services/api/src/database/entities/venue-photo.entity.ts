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
import type { Venue } from './venue.entity';

/** `venue_photos` (migration 003). */
@Entity({ name: 'venue_photos' })
@Index('venue_photos_venue_idx', ['venueId', 'sortOrder'])
@Check('venue_photos_moderation_status_check', `moderation_status IN ('pending', 'approved', 'rejected')`)
export class VenuePhoto {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'venue_photos_pkey' })
  id!: string;

  @Column({ name: 'venue_id', type: 'uuid' })
  venueId!: string;

  @ManyToOne('Venue', (venue: Venue) => venue.photos, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'venue_id', foreignKeyConstraintName: 'venue_photos_venue_id_fkey' })
  venue?: Relation<Venue>;

  @Column({ type: 'text' })
  url!: string;

  @Column({ name: 'sort_order', type: 'smallint', default: 0 })
  sortOrder!: number;

  @Column({ name: 'moderation_status', type: 'text', default: 'pending' })
  moderationStatus!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
