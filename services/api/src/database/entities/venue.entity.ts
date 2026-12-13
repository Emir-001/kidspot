import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Point,
  type Relation,
  VersionColumn,
} from 'typeorm';
import type { Review } from './review.entity';
import type { User } from './user.entity';
import type { VenueHours } from './venue-hours.entity';
import type { VenuePhoto } from './venue-photo.entity';

/**
 * Generated `search_vector` expression exactly as PostgreSQL stores it
 * (`pg_get_expr`) for migration 003's
 * `to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(description,'') || ' ' || coalesce(city,'') || ' ' || coalesce(address,''))`.
 * `db:check-entities` compares this text with the live database.
 */
export const VENUE_SEARCH_VECTOR_EXPRESSION =
  "to_tsvector('simple'::regconfig, (((((((COALESCE(name, ''::character varying))::text || ' '::text) || COALESCE(description, ''::text)) || ' '::text) || (COALESCE(city, ''::character varying))::text) || ' '::text) || COALESCE(address, ''::text)))";

/**
 * `venues` (migrations 003, 005, 007, 015). `slug` is filled by the
 * `venues_slug_trigger` on insert, `average_rating`/`review_count` by
 * `reviews_rating_trigger`, `updated_at` by `venues_touch_trigger`.
 */
@Entity({ name: 'venues' })
@Index('venues_location_gist', ['location'], { spatial: true })
@Index('venues_city_type_idx', ['city', 'venueType'])
@Index('venues_age_idx', ['ageMin', 'ageMax'])
@Index('venues_published_idx', ['status'], { where: "status = 'published'::text" })
@Index('venues_slug_key', ['slug'], { unique: true })
// GIN indexes, a trigram operator class and an expression index (kidspot_slugify(city)):
// TypeORM has no syntax for these, so they are declared (not dropped) but not synchronised.
@Index('venues_search_gin', { synchronize: false })
@Index('venues_name_trgm', { synchronize: false })
@Index('venues_city_slug_idx', { synchronize: false })
@Check('venues_venue_type_check', `venue_type IN ('restaurant', 'cafe', 'park', 'playground', 'museum', 'aquapark', 'indoor_play', 'zoo', 'library', 'other')`)
@Check('venues_age_min_check', 'age_min BETWEEN 0 AND 18')
@Check('venues_age_max_check', 'age_max BETWEEN 0 AND 18')
@Check('venues_price_range_check', `price_range IN ('free', 'low', 'medium', 'high')`)
@Check('venues_status_check', `status IN ('draft', 'pending', 'published', 'suspended')`)
export class Venue {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'venues_pkey' })
  id!: string;

  @Column({ name: 'owner_user_id', type: 'uuid', nullable: true })
  ownerUserId!: string | null;

  @ManyToOne('User', { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'owner_user_id', foreignKeyConstraintName: 'venues_owner_user_id_fkey' })
  owner?: Relation<User> | null;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'venue_type', type: 'text' })
  venueType!: string;

  @Column({ name: 'age_min', type: 'smallint', default: 0 })
  ageMin!: number;

  @Column({ name: 'age_max', type: 'smallint', default: 12 })
  ageMax!: number;

  @Column({ type: 'geography', spatialFeatureType: 'Point', srid: 4326 })
  location!: Point;

  @Column({ type: 'text' })
  address!: string;

  @Column({ type: 'varchar', length: 100 })
  city!: string;

  @Column({ type: 'char', length: 2 })
  country!: string;

  @Column({ type: 'text', default: 'Europe/Istanbul' })
  timezone!: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  phone!: string | null;

  @Column({ type: 'text', nullable: true })
  website!: string | null;

  @Column({ name: 'price_range', type: 'text', default: 'medium' })
  priceRange!: string;

  /** numeric: pg returns it as a string. */
  @Column({ name: 'price_amount', type: 'numeric', precision: 10, scale: 2, nullable: true })
  priceAmount!: string | null;

  @Column({ name: 'has_parking', type: 'boolean', default: false })
  hasParking!: boolean;

  @Column({ name: 'has_wc', type: 'boolean', default: true })
  hasWc!: boolean;

  @Column({ name: 'has_baby_changing', type: 'boolean', default: false })
  hasBabyChanging!: boolean;

  @Column({ name: 'is_accessible', type: 'boolean', default: false })
  isAccessible!: boolean;

  @Column({ name: 'is_indoor', type: 'boolean', default: true })
  isIndoor!: boolean;

  @Column({ name: 'is_outdoor', type: 'boolean', default: false })
  isOutdoor!: boolean;

  @Column({ type: 'text', default: 'draft' })
  status!: string;

  @Column({ type: 'boolean', default: false })
  verified!: boolean;

  @Column({ name: 'verified_by', type: 'uuid', nullable: true })
  verifiedById!: string | null;

  @ManyToOne('User', { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'verified_by', foreignKeyConstraintName: 'venues_verified_by_fkey' })
  verifiedBy?: Relation<User> | null;

  /** numeric(3,2): pg returns it as a string; maintained by reviews_rating_trigger. */
  @Column({ name: 'average_rating', type: 'numeric', precision: 3, scale: 2, default: 0 })
  averageRating!: string;

  @Column({ name: 'review_count', type: 'integer', default: 0 })
  reviewCount!: number;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;

  /** Full-text search vector, GENERATED ALWAYS ... STORED: never written by the app. */
  @Column({
    name: 'search_vector',
    type: 'tsvector',
    nullable: true,
    generatedType: 'STORED',
    asExpression: VENUE_SEARCH_VECTOR_EXPRESSION,
    select: false,
    insert: false,
    update: false,
  })
  searchVector?: string;

  /** Set by venues_slug_trigger when omitted on insert. */
  @Column({ type: 'varchar', length: 160 })
  slug!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district!: string | null;

  /**
   * Optimistic-locking counter (migration 015). PATCH /venues/:id updates only
   * when the client's version matches and increments it; TypeORM update
   * builders on Venue also bump it, the rating trigger (SQL) does not.
   */
  @VersionColumn({ type: 'integer', default: 1 })
  version!: number;

  @OneToMany('Review', (review: Review) => review.venue)
  reviews?: Relation<Review>[];

  @OneToMany('VenueHours', (hours: VenueHours) => hours.venue)
  hours?: Relation<VenueHours>[];

  @OneToMany('VenuePhoto', (photo: VenuePhoto) => photo.venue)
  photos?: Relation<VenuePhoto>[];
}
