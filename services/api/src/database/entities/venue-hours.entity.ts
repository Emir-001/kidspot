import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm';
import type { Venue } from './venue.entity';

/** `venue_hours` (migration 003): one row per venue and weekday (0 = Sunday). */
@Entity({ name: 'venue_hours' })
@Check('venue_hours_day_of_week_check', 'day_of_week BETWEEN 0 AND 6')
export class VenueHours {
  @PrimaryColumn({ name: 'venue_id', type: 'uuid', primaryKeyConstraintName: 'venue_hours_pkey' })
  venueId!: string;

  @PrimaryColumn({ name: 'day_of_week', type: 'smallint', primaryKeyConstraintName: 'venue_hours_pkey' })
  dayOfWeek!: number;

  @ManyToOne('Venue', (venue: Venue) => venue.hours, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'venue_id', foreignKeyConstraintName: 'venue_hours_venue_id_fkey' })
  venue?: Relation<Venue>;

  @Column({ name: 'opens_at', type: 'time', nullable: true })
  opensAt!: string | null;

  @Column({ name: 'closes_at', type: 'time', nullable: true })
  closesAt!: string | null;

  @Column({ name: 'is_closed', type: 'boolean', default: false })
  isClosed!: boolean;
}
