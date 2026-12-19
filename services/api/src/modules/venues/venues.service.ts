import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, type SelectQueryBuilder } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { Review, User, Venue, VenueHours, VenuePhoto } from '../../database/entities';
import { selectAs } from '../../database/select-as';
import { toPrefixTsquery } from '../search/prefix-tsquery';
import { UsersService } from '../users/users.service';
import type { CreateVenueDto } from './dto/create-venue.dto';
import type { ListVenuesDto } from './dto/list-venues.dto';
import type { UpdateVenueDto } from './dto/update-venue.dto';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Upper bound of GET /users/me/venues (no pagination). */
const MY_VENUES_LIMIT = 100;

/** Search point as geography; uses the bound :lng / :lat parameters. */
// Raw SQL (allowed): PostGIS point constructor.
const SEARCH_POINT = 'ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography';

/** The venue's local wall-clock time. */
// Raw SQL (allowed): time-zone arithmetic (each venue has its own IANA time zone).
const LOCAL_NOW = '(now() AT TIME ZONE v.timezone)';

/**
 * EXISTS sub-query: true when the venue's local time falls inside today's
 * opening window (windows past midnight, closes_at <= opens_at, included).
 */
function isOpenNow(qb: SelectQueryBuilder<Venue>): string {
  const hours = qb
    .subQuery()
    .select('1')
    .from(VenueHours, 'h')
    .where('h.venue_id = v.id')
    .andWhere('h.is_closed = FALSE')
    .andWhere('h.opens_at IS NOT NULL')
    .andWhere('h.closes_at IS NOT NULL')
    .andWhere(`h.day_of_week = EXTRACT(DOW FROM ${LOCAL_NOW})::int`)
    .andWhere(
      `((h.closes_at > h.opens_at AND ${LOCAL_NOW}::time >= h.opens_at AND ${LOCAL_NOW}::time < h.closes_at)` +
        ` OR (h.closes_at <= h.opens_at AND (${LOCAL_NOW}::time >= h.opens_at OR ${LOCAL_NOW}::time < h.closes_at)))`,
    );
  return `EXISTS ${hours.getQuery()}`;
}

/** Raw list columns: pg types as returned (numeric → string, PostGIS doubles → number). */
const VENUE_COLUMNS = {
  id: 'v.id',
  slug: 'v.slug',
  name: 'v.name',
  venue_type: 'v.venueType',
  city: 'v.city',
  district: 'v.district',
  country: 'v.country',
  age_min: 'v.ageMin',
  age_max: 'v.ageMax',
  price_range: 'v.priceRange',
  is_indoor: 'v.isIndoor',
  is_outdoor: 'v.isOutdoor',
  verified: 'v.verified',
  average_rating: 'v.averageRating',
  review_count: 'v.reviewCount',
  // Raw SQL (allowed): PostGIS point -> latitude / longitude.
  lat: 'ST_Y(v.location::geometry)',
  lng: 'ST_X(v.location::geometry)',
};

interface VenueRow {
  id: string;
  slug: string;
  name: string;
  venue_type: string;
  city: string;
  district: string | null;
  country: string;
  age_min: number;
  age_max: number;
  price_range: string;
  is_indoor: boolean;
  is_outdoor: boolean;
  verified: boolean;
  average_rating: string | number;
  review_count: number;
  lat: number;
  lng: number;
  distance_meters: string | number | null;
  is_open_now: boolean;
  photo_url: string | null;
}

function toVenueSummary(row: VenueRow) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    venueType: row.venue_type,
    city: row.city,
    district: row.district,
    country: row.country,
    ageMin: row.age_min,
    ageMax: row.age_max,
    priceRange: row.price_range,
    isIndoor: row.is_indoor,
    isOutdoor: row.is_outdoor,
    lat: row.lat,
    lng: row.lng,
    distanceMeters: row.distance_meters === null ? null : Math.round(Number(row.distance_meters)),
    averageRating: Number(row.average_rating),
    reviewCount: row.review_count,
    isOpenNow: row.is_open_now,
    photoUrl: row.photo_url,
    verified: row.verified,
  };
}

/** `HH:MM:SS[.ffffff]` (pg TIME) → `HH:MM`, like to_char(time, 'HH24:MI'). */
const hhmm = (time: string | null) => (time === null ? null : time.slice(0, 5));

@Injectable()
export class VenuesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
  ) {}

  private venues() {
    return this.dataSource.getRepository(Venue);
  }

  async list(dto: ListVenuesDto) {
    if ((dto.lat === undefined) !== (dto.lng === undefined)) {
      throw new BadRequestException('lat and lng must be provided together.');
    }
    if (dto.sort === 'distance' && dto.lat === undefined) {
      throw new BadRequestException('sort=distance requires lat and lng.');
    }
    if (dto.ageFrom !== undefined && dto.ageTo !== undefined && dto.ageFrom > dto.ageTo) {
      throw new BadRequestException('ageFrom cannot be greater than ageTo.');
    }

    const [rows, total] = await Promise.all([
      this.buildListQuery(dto).getRawMany<VenueRow>(),
      this.applyListFilters(this.venues().createQueryBuilder('v'), dto).getCount(),
    ]);

    return {
      items: rows.map(toVenueSummary),
      page: dto.page,
      limit: dto.limit,
      total,
      hasMore: dto.offset + rows.length < total,
    };
  }

  /** WHERE clause shared by the list and its count. */
  private applyListFilters(qb: SelectQueryBuilder<Venue>, dto: ListVenuesDto): SelectQueryBuilder<Venue> {
    qb.where('v.status = :status', { status: 'published' });

    // Input with no letters/digits (e.g. "!!") is treated like an absent q.
    const tsquery = dto.q ? toPrefixTsquery(dto.q) : null;
    if (tsquery) {
      // Raw SQL (allowed): PostgreSQL full-text prefix search; :q is the sanitised
      // `word:* & word:*` string from toPrefixTsquery, bound as a parameter.
      qb.andWhere("v.searchVector @@ to_tsquery('simple', :q)", { q: tsquery });
    }
    if (dto.age !== undefined) {
      qb.andWhere('v.ageMin <= :age AND v.ageMax >= :age', { age: dto.age });
    }
    // Range overlap: [age_min, age_max] intersects [ageFrom, ageTo]; either bound may be open.
    if (dto.ageTo !== undefined) {
      qb.andWhere('v.ageMin <= :ageTo', { ageTo: dto.ageTo });
    }
    if (dto.ageFrom !== undefined) {
      qb.andWhere('v.ageMax >= :ageFrom', { ageFrom: dto.ageFrom });
    }
    if (dto.venueType) {
      qb.andWhere('v.venueType = :venueType', { venueType: dto.venueType });
    }
    if (dto.city) {
      // Raw SQL (allowed): search expression. Slugifying both sides (DB function from migration 005,
      // backs the venues_city_slug_idx expression index) accepts "istanbul", "Istanbul", "İstanbul".
      qb.andWhere('kidspot_slugify(v.city) = kidspot_slugify(:city)', { city: dto.city });
    }
    if (dto.priceRange) {
      qb.andWhere('v.priceRange = :priceRange', { priceRange: dto.priceRange });
    }
    if (dto.lat !== undefined && dto.lng !== undefined) {
      // Raw SQL (allowed): PostGIS radius filter on the GIST-indexed geography column.
      qb.andWhere(`ST_DWithin(v.location, ${SEARCH_POINT}, :radius)`, {
        lng: dto.lng,
        lat: dto.lat,
        radius: dto.radiusMeters ?? 25_000,
      });
    }
    if (dto.openNow) {
      qb.andWhere(isOpenNow(qb));
    }
    return qb;
  }

  private buildListQuery(dto: ListVenuesDto): SelectQueryBuilder<Venue> {
    const qb = this.venues().createQueryBuilder('v');
    const hasPoint = dto.lat !== undefined && dto.lng !== undefined;
    // Raw SQL (allowed): PostGIS distance in metres from the search point.
    const distance = hasPoint ? `ST_Distance(v.location, ${SEARCH_POINT})` : 'NULL::double precision';
    const firstPhoto = qb
      .subQuery()
      .select('p.url')
      .from(VenuePhoto, 'p')
      .where('p.venue_id = v.id')
      .andWhere('p.moderation_status = :approved')
      .orderBy('p.sort_order')
      .limit(1)
      .getQuery();

    selectAs(qb, {
      ...VENUE_COLUMNS,
      distance_meters: distance,
      is_open_now: isOpenNow(qb),
      photo_url: firstPhoto,
    }).setParameter('approved', 'approved');
    this.applyListFilters(qb, dto);

    if (dto.sort === 'rating') {
      qb.orderBy('v.averageRating', 'DESC').addOrderBy('v.reviewCount', 'DESC');
      if (hasPoint) qb.addOrderBy(distance, 'ASC', 'NULLS LAST');
    } else {
      // Without a point the distance is NULL for every row, so it does not change the order.
      if (hasPoint) qb.orderBy(distance, 'ASC', 'NULLS LAST');
      qb.addOrderBy('v.averageRating', 'DESC').addOrderBy('v.reviewCount', 'DESC');
    }
    return qb.limit(dto.limit).offset(dto.offset);
  }

  /** Published cities with their venue counts, busiest first. */
  async listCities() {
    const rows = await this.venues()
      .createQueryBuilder('v')
      .select('v.city', 'city')
      .addSelect('v.country', 'country')
      // Raw SQL (allowed): DB slug function (migration 005), the same key the city filter searches on.
      .addSelect('kidspot_slugify(v.city)', 'slug')
      .addSelect('COUNT(*)::int', 'venue_count')
      .where('v.status = :status', { status: 'published' })
      .groupBy('v.city')
      .addGroupBy('v.country')
      .orderBy('venue_count', 'DESC')
      .addOrderBy('v.city', 'ASC')
      .getRawMany<{ city: string; country: string; slug: string; venue_count: number }>();
    return rows.map((row) => ({
      city: row.city,
      country: row.country,
      slug: row.slug,
      venueCount: row.venue_count,
    }));
  }

  /**
   * Detail lookup by UUID or by slug (web URLs use slugs). Only published
   * venues are public; a pending/draft venue is visible to its owner and to
   * admins (`viewer`), everyone else gets 404.
   */
  async getByIdOrSlug(idOrSlug: string, viewer?: Pick<AuthenticatedUser, 'id'>) {
    const isUuid = UUID_PATTERN.test(idOrSlug);
    if (!isUuid && (idOrSlug.length > 160 || !SLUG_PATTERN.test(idOrSlug))) {
      throw new BadRequestException('Expected a venue UUID or slug.');
    }

    const viewerId = viewer && UUID_PATTERN.test(viewer.id) ? viewer.id : null;
    const lookupKey = isUuid ? idOrSlug.toLowerCase() : idOrSlug;

    const qb = this.venues().createQueryBuilder('v');
    // Signed-in viewers only: anonymous requests skip the admin sub-query entirely.
    const isAdmin = viewerId
      ? qb
          .subQuery()
          .select('1')
          .from(User, 'a')
          .where('a.id = :viewerId')
          .andWhere('a.role = :admin')
          .getQuery()
      : null;
    selectAs(qb, {
      ...VENUE_COLUMNS,
      description: 'v.description',
      status: 'v.status',
      address: 'v.address',
      phone: 'v.phone',
      website: 'v.website',
      has_parking: 'v.hasParking',
      has_wc: 'v.hasWc',
      has_baby_changing: 'v.hasBabyChanging',
      is_accessible: 'v.isAccessible',
      version: 'v.version',
      is_open_now: isOpenNow(qb),
      ...(isAdmin ? { can_edit: `(v.ownerUserId = :viewerId OR EXISTS ${isAdmin})` } : {}),
    })
      .where(isUuid ? 'v.id = :key' : 'v.slug = :key', { key: lookupKey })
      .andWhere(
        new Brackets((visible) => {
          visible.where('v.status = :published', { published: 'published' });
          if (isAdmin) {
            visible.orWhere(
              new Brackets((hidden) =>
                hidden.where('v.status IN (:...hiddenStatuses)').andWhere(
                  new Brackets((allowed) =>
                    allowed.where('v.ownerUserId = :viewerId').orWhere(`EXISTS ${isAdmin}`),
                  ),
                ),
              ),
              { hiddenStatuses: ['pending', 'draft'], viewerId, admin: 'admin' },
            );
          }
        }),
      );

    const row = await qb.getRawOne();
    if (!row) {
      throw new NotFoundException('Venue not found.');
    }

    const [photos, hours, ratings] = await Promise.all([
      this.dataSource.getRepository(VenuePhoto).find({
        where: { venueId: row.id, moderationStatus: 'approved' },
        order: { sortOrder: 'ASC' },
      }),
      this.dataSource.getRepository(VenueHours).find({
        where: { venueId: row.id, isClosed: false },
        order: { dayOfWeek: 'ASC' },
      }),
      // Category averages over published reviews, rounded in the database (numeric, 1 decimal).
      this.dataSource
        .getRepository(Review)
        .createQueryBuilder('r')
        .select('COUNT(*)::int', 'count')
        .addSelect('ROUND(AVG(r.cleanlinessRating)::numeric, 1)', 'cleanliness')
        .addSelect('ROUND(AVG(r.funRating)::numeric, 1)', 'fun')
        .addSelect('ROUND(AVG(r.safetyRating)::numeric, 1)', 'safety')
        .where('r.venueId = :venueId AND r.status = :status', { venueId: row.id, status: 'published' })
        .getRawOne<{ count: number; cleanliness: string | null; fun: string | null; safety: string | null }>(),
    ]);
    const toNumber = (value: string | null | undefined) => (value == null ? null : Number(value));
    const photoItems = photos.map((photo) => ({
      id: photo.id,
      url: photo.url,
      sortOrder: photo.sortOrder,
      moderationStatus: photo.moderationStatus,
    }));

    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      venueType: row.venue_type,
      city: row.city,
      district: row.district ?? null,
      country: row.country,
      ageMin: row.age_min,
      ageMax: row.age_max,
      priceRange: row.price_range,
      isIndoor: row.is_indoor,
      isOutdoor: row.is_outdoor,
      verified: row.verified,
      averageRating: Number(row.average_rating),
      reviewCount: row.review_count,
      status: row.status,
      address: row.address,
      phone: row.phone,
      website: row.website,
      hasParking: row.has_parking,
      hasWc: row.has_wc,
      hasBabyChanging: row.has_baby_changing,
      isAccessible: row.is_accessible,
      lat: row.lat,
      lng: row.lng,
      distanceMeters: null,
      isOpenNow: row.is_open_now,
      photoUrl: photoItems[0]?.url ?? null,
      photos: photoItems,
      openingHours: hours.map((h) => ({
        dayOfWeek: h.dayOfWeek,
        opensAt: hhmm(h.opensAt),
        closesAt: hhmm(h.closesAt),
      })),
      // null when the venue has no published reviews.
      categoryRatings: ratings && ratings.count > 0
        ? {
            cleanliness: toNumber(ratings.cleanliness),
            fun: toNumber(ratings.fun),
            safety: toNumber(ratings.safety),
          }
        : null,
      // Optimistic-locking counter: send it back unchanged in PATCH /venues/:id.
      version: row.version,
      // Owner or admin (same rule as PATCH /venues/:id); always false for anonymous viewers.
      canEdit: row.can_edit === true,
    };
  }

  /** The caller's own venues in every status, newest first (GET /users/me/venues). */
  async listMine(user: AuthenticatedUser) {
    const venues = await this.venues().find({
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        venueType: true,
        status: true,
        version: true,
        createdAt: true,
        updatedAt: true,
      },
      where: { ownerUserId: user.id },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: MY_VENUES_LIMIT,
    });
    return {
      items: venues.map((venue) => ({
        id: venue.id,
        slug: venue.slug,
        name: venue.name,
        city: venue.city,
        venueType: venue.venueType,
        status: venue.status,
        version: venue.version,
        createdAt: venue.createdAt.toISOString(),
        updatedAt: venue.updatedAt.toISOString(),
      })),
    };
  }

  async create(user: AuthenticatedUser, dto: CreateVenueDto) {
    await this.usersService.requireOnboarded(user);

    const ageMin = dto.ageMin ?? 0;
    const ageMax = dto.ageMax ?? 12;
    if (ageMin > ageMax) {
      throw new BadRequestException('ageMin cannot be greater than ageMax.');
    }

    // `slug` is left out: venues_slug_trigger derives it from name + city.
    const inserted = await this.venues().insert({
      ownerUserId: user.id,
      name: dto.name,
      description: dto.description ?? null,
      venueType: dto.venueType,
      ageMin,
      ageMax,
      // GeoJSON point; TypeORM writes ST_SetSRID(ST_GeomFromGeoJSON(...), 4326)::geography.
      location: { type: 'Point', coordinates: [dto.lng, dto.lat] },
      address: dto.address,
      city: dto.city,
      country: dto.country,
      phone: dto.phone ?? null,
      website: dto.website ?? null,
      priceRange: dto.priceRange ?? 'medium',
      hasParking: dto.hasParking ?? false,
      hasWc: dto.hasWc ?? true,
      hasBabyChanging: dto.hasBabyChanging ?? false,
      isAccessible: dto.isAccessible ?? false,
      isIndoor: dto.isIndoor ?? true,
      isOutdoor: dto.isOutdoor ?? false,
      status: 'pending',
    });

    return this.getByIdOrSlug((inserted.identifiers[0] as { id: string }).id, user);
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateVenueDto) {
    const owner = await this.venues().findOne({ select: { ownerUserId: true }, where: { id } });
    if (!owner) {
      throw new NotFoundException('Venue not found.');
    }

    const profile = await this.dataSource
      .getRepository(User)
      .findOne({ select: { role: true }, where: { id: user.id } });
    const isAdmin = profile?.role === 'admin';
    if (owner.ownerUserId !== user.id && !isAdmin) {
      throw new ForbiddenException('You can only edit venues you own.');
    }

    if (dto.lat !== undefined || dto.lng !== undefined) {
      throw new BadRequestException(
        'Changing a venue location requires re-verification; contact support.',
      );
    }

    // Only fields present in the request change (an explicit null clears a nullable column).
    const fields = {
      name: dto.name,
      description: dto.description,
      venueType: dto.venueType,
      ageMin: dto.ageMin,
      ageMax: dto.ageMax,
      address: dto.address,
      city: dto.city,
      country: dto.country,
      phone: dto.phone,
      website: dto.website,
      priceRange: dto.priceRange,
      hasParking: dto.hasParking,
      hasWc: dto.hasWc,
      hasBabyChanging: dto.hasBabyChanging,
      isAccessible: dto.isAccessible,
      isIndoor: dto.isIndoor,
      isOutdoor: dto.isOutdoor,
    };
    const changes = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    ) as QueryDeepPartialEntity<Venue>;

    // Optimistic lock: write only if nobody saved since the client loaded `version`
    // (compare-and-set in one UPDATE, so two concurrent edits cannot both win).
    // Runs even without field changes, so a stale client always learns about the conflict.
    const result = await this.venues()
      .createQueryBuilder()
      .update(Venue)
      .set({ ...changes, version: () => 'version + 1' })
      .where('id = :id AND version = :version', { id, version: dto.version })
      .execute();
    if (!result.affected) {
      throw new ConflictException({
        message: 'This venue was changed by someone else. Reload it and apply your edit again.',
        error: 'Conflict',
        code: 'version_conflict',
      });
    }

    return this.getByIdOrSlug(id, user);
  }
}

