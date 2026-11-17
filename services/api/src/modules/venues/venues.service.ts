import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { DatabaseService } from '../../database/database.service';
import { UsersService } from '../users/users.service';
import type { CreateVenueDto } from './dto/create-venue.dto';
import type { ListVenuesDto } from './dto/list-venues.dto';
import type { UpdateVenueDto } from './dto/update-venue.dto';

/** True when the venue's local time falls inside today's opening window. */
const IS_OPEN_NOW = `
  EXISTS (
    SELECT 1 FROM venue_hours h
    WHERE h.venue_id = v.id
      AND h.is_closed = FALSE
      AND h.opens_at IS NOT NULL
      AND h.closes_at IS NOT NULL
      AND h.day_of_week = EXTRACT(DOW FROM (now() AT TIME ZONE v.timezone))::int
      AND (
        (h.closes_at > h.opens_at
          AND (now() AT TIME ZONE v.timezone)::time >= h.opens_at
          AND (now() AT TIME ZONE v.timezone)::time < h.closes_at)
        OR
        (h.closes_at <= h.opens_at
          AND ((now() AT TIME ZONE v.timezone)::time >= h.opens_at
               OR (now() AT TIME ZONE v.timezone)::time < h.closes_at))
      )
  )
`;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const VENUE_COLUMNS = `
  v.id, v.slug, v.name, v.venue_type, v.city, v.district, v.country, v.age_min, v.age_max,
  v.price_range, v.is_indoor, v.is_outdoor, v.verified,
  v.average_rating, v.review_count,
  ST_Y(v.location::geometry) AS lat,
  ST_X(v.location::geometry) AS lng
`;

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

@Injectable()
export class VenuesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly usersService: UsersService,
  ) {}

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

    const listQuery = this.buildListQuery(dto, false);
    const countQuery = this.buildListQuery(dto, true);

    const [itemsResult, countResult] = await Promise.all([
      this.db.query<VenueRow>(listQuery.sql, listQuery.values),
      this.db.query<{ total: number }>(countQuery.sql, countQuery.values),
    ]);

    const total = countResult.rows[0]?.total ?? 0;
    return {
      items: itemsResult.rows.map(toVenueSummary),
      page: dto.page,
      limit: dto.limit,
      total,
      hasMore: dto.offset + itemsResult.rows.length < total,
    };
  }

  private buildListQuery(dto: ListVenuesDto, forCount: boolean) {
    const values: unknown[] = [];
    const bind = (value: unknown): string => {
      values.push(value);
      return `$${values.length}`;
    };

    const conditions: string[] = ["v.status = 'published'"];

    if (dto.q) {
      conditions.push(`v.search_vector @@ websearch_to_tsquery('simple', ${bind(dto.q)})`);
    }
    if (dto.age !== undefined) {
      const age = bind(dto.age);
      conditions.push(`v.age_min <= ${age} AND v.age_max >= ${age}`);
    }
    // Range overlap: [age_min, age_max] intersects [ageFrom, ageTo]; either bound may be open.
    if (dto.ageTo !== undefined) {
      conditions.push(`v.age_min <= ${bind(dto.ageTo)}`);
    }
    if (dto.ageFrom !== undefined) {
      conditions.push(`v.age_max >= ${bind(dto.ageFrom)}`);
    }
    if (dto.venueType) {
      conditions.push(`v.venue_type = ${bind(dto.venueType)}`);
    }
    if (dto.city) {
      // Slugifying both sides accepts "istanbul", "Istanbul" and "İstanbul" alike.
      conditions.push(`kidspot_slugify(v.city) = kidspot_slugify(${bind(dto.city)})`);
    }
    if (dto.priceRange) {
      conditions.push(`v.price_range = ${bind(dto.priceRange)}`);
    }

    let distanceExpression = 'NULL::double precision';
    if (dto.lat !== undefined && dto.lng !== undefined) {
      const point = `ST_SetSRID(ST_MakePoint(${bind(dto.lng)}, ${bind(dto.lat)}), 4326)::geography`;
      distanceExpression = `ST_Distance(v.location, ${point})`;
      conditions.push(`ST_DWithin(v.location, ${point}, ${bind(dto.radiusMeters ?? 25_000)})`);
    }

    if (dto.openNow) {
      conditions.push(IS_OPEN_NOW);
    }

    const where = conditions.join(' AND ');

    if (forCount) {
      return {
        sql: `SELECT count(*)::int AS total FROM venues v WHERE ${where}`,
        values,
      };
    }

    return {
      sql: `
        SELECT ${VENUE_COLUMNS},
               ${distanceExpression} AS distance_meters,
               (${IS_OPEN_NOW}) AS is_open_now,
               (SELECT p.url FROM venue_photos p
                 WHERE p.venue_id = v.id AND p.moderation_status = 'approved'
                 ORDER BY p.sort_order LIMIT 1) AS photo_url
        FROM venues v
        WHERE ${where}
        ORDER BY ${
          dto.sort === 'rating'
            ? `v.average_rating DESC, v.review_count DESC, ${distanceExpression} ASC NULLS LAST`
            : `${distanceExpression} ASC NULLS LAST, v.average_rating DESC, v.review_count DESC`
        }
        LIMIT ${bind(dto.limit)} OFFSET ${bind(dto.offset)}
      `,
      values,
    };
  }

  /** Published cities with their venue counts, busiest first. */
  async listCities() {
    const { rows } = await this.db.query<{
      city: string;
      country: string;
      slug: string;
      venue_count: number;
    }>(
      `SELECT v.city, v.country, kidspot_slugify(v.city) AS slug, count(*)::int AS venue_count
       FROM venues v
       WHERE v.status = 'published'
       GROUP BY v.city, v.country
       ORDER BY venue_count DESC, v.city ASC`,
    );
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

    const { rows } = await this.db.query(
      `SELECT v.id, v.slug, v.name, v.description, v.venue_type, v.city, v.district, v.country,
              v.age_min, v.age_max, v.price_range, v.is_indoor, v.is_outdoor,
              v.verified, v.average_rating, v.review_count, v.status,
              v.address, v.phone, v.website, v.has_parking, v.has_wc,
              v.has_baby_changing, v.is_accessible,
              ST_Y(v.location::geometry) AS lat,
              ST_X(v.location::geometry) AS lng,
              (${IS_OPEN_NOW}) AS is_open_now,
              (
                SELECT json_agg(json_build_object(
                  'id', p.id, 'url', p.url, 'sortOrder', p.sort_order,
                  'moderationStatus', p.moderation_status
                ) ORDER BY p.sort_order)
                FROM venue_photos p
                WHERE p.venue_id = v.id AND p.moderation_status = 'approved'
              ) AS photos,
              (
                SELECT json_agg(json_build_object(
                  'dayOfWeek', h.day_of_week,
                  'opensAt', to_char(h.opens_at, 'HH24:MI'),
                  'closesAt', to_char(h.closes_at, 'HH24:MI')
                ) ORDER BY h.day_of_week)
                FROM venue_hours h
                WHERE h.venue_id = v.id AND h.is_closed = FALSE
              ) AS opening_hours,
              (
                -- No row (-> NULL) when the venue has no published reviews.
                SELECT json_build_object(
                  'cleanliness', round(avg(r.cleanliness_rating)::numeric, 1),
                  'fun', round(avg(r.fun_rating)::numeric, 1),
                  'safety', round(avg(r.safety_rating)::numeric, 1)
                )
                FROM reviews r
                WHERE r.venue_id = v.id AND r.status = 'published'
                HAVING count(*) > 0
              ) AS category_ratings
       FROM venues v
       WHERE ${isUuid ? 'v.id = $1' : 'v.slug = $1'}
         AND (
           v.status = 'published'
           ${
             viewerId
               ? `OR (v.status IN ('pending', 'draft') AND (
                    v.owner_user_id = $2
                    OR EXISTS (SELECT 1 FROM users a WHERE a.id = $2 AND a.role = 'admin')
                  ))`
               : ''
           }
         )`,
      viewerId ? [lookupKey, viewerId] : [lookupKey],
    );

    const row = rows[0];
    if (!row) {
      throw new NotFoundException('Venue not found.');
    }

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
      photoUrl: row.photos?.[0]?.url ?? null,
      photos: row.photos ?? [],
      openingHours: row.opening_hours ?? [],
      categoryRatings: row.category_ratings ?? null,
    };
  }

  async create(user: AuthenticatedUser, dto: CreateVenueDto) {
    await this.usersService.requireOnboarded(user);

    const ageMin = dto.ageMin ?? 0;
    const ageMax = dto.ageMax ?? 12;
    if (ageMin > ageMax) {
      throw new BadRequestException('ageMin cannot be greater than ageMax.');
    }

    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO venues (
         owner_user_id, name, description, venue_type, age_min, age_max,
         location, address, city, country, phone, website, price_range,
         has_parking, has_wc, has_baby_changing, is_accessible, is_indoor, is_outdoor,
         status
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography,
         $9, $10, $11, $12, $13, $14,
         $15, $16, $17, $18, $19, $20,
         'pending'
       )
       RETURNING id`,
      [
        user.id,
        dto.name,
        dto.description ?? null,
        dto.venueType,
        ageMin,
        ageMax,
        dto.lat,
        dto.lng,
        dto.address,
        dto.city,
        dto.country,
        dto.phone ?? null,
        dto.website ?? null,
        dto.priceRange ?? 'medium',
        dto.hasParking ?? false,
        dto.hasWc ?? true,
        dto.hasBabyChanging ?? false,
        dto.isAccessible ?? false,
        dto.isIndoor ?? true,
        dto.isOutdoor ?? false,
      ],
    );

    return this.getByIdOrSlug(rows[0].id, user);
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateVenueDto) {
    const ownership = await this.db.query<{ owner_user_id: string | null }>(
      'SELECT owner_user_id FROM venues WHERE id = $1',
      [id],
    );
    const owner = ownership.rows[0];
    if (!owner) {
      throw new NotFoundException('Venue not found.');
    }

    const profile = await this.db.query<{ role: string }>('SELECT role FROM users WHERE id = $1', [
      user.id,
    ]);
    const isAdmin = profile.rows[0]?.role === 'admin';
    if (owner.owner_user_id !== user.id && !isAdmin) {
      throw new ForbiddenException('You can only edit venues you own.');
    }

    if (dto.lat !== undefined || dto.lng !== undefined) {
      throw new BadRequestException(
        'Changing a venue location requires re-verification; contact support.',
      );
    }

    const columnMap: Record<string, { column: string; value: unknown }> = {
      name: { column: 'name', value: dto.name },
      description: { column: 'description', value: dto.description },
      venueType: { column: 'venue_type', value: dto.venueType },
      ageMin: { column: 'age_min', value: dto.ageMin },
      ageMax: { column: 'age_max', value: dto.ageMax },
      address: { column: 'address', value: dto.address },
      city: { column: 'city', value: dto.city },
      country: { column: 'country', value: dto.country },
      phone: { column: 'phone', value: dto.phone },
      website: { column: 'website', value: dto.website },
      priceRange: { column: 'price_range', value: dto.priceRange },
      hasParking: { column: 'has_parking', value: dto.hasParking },
      hasWc: { column: 'has_wc', value: dto.hasWc },
      hasBabyChanging: { column: 'has_baby_changing', value: dto.hasBabyChanging },
      isAccessible: { column: 'is_accessible', value: dto.isAccessible },
      isIndoor: { column: 'is_indoor', value: dto.isIndoor },
      isOutdoor: { column: 'is_outdoor', value: dto.isOutdoor },
    };

    const assignments: string[] = [];
    const values: unknown[] = [id];
    for (const entry of Object.values(columnMap)) {
      if (entry.value !== undefined) {
        values.push(entry.value);
        assignments.push(`${entry.column} = $${values.length}`);
      }
    }

    if (assignments.length > 0) {
      await this.db.query(
        `UPDATE venues SET ${assignments.join(', ')} WHERE id = $1`,
        values,
      );
    }

    return this.getByIdOrSlug(id, user);
  }
}
