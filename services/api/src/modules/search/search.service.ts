import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Venue } from '../../database/entities';
import { selectAs } from '../../database/select-as';
import type { SearchDto } from './dto/search.dto';

/** websearch_to_tsquery over the generated `search_vector` column. */
// Raw SQL (allowed): PostgreSQL full-text search expression (bound :q parameter).
const MATCHES_QUERY = "v.searchVector @@ websearch_to_tsquery('simple', :q)";
// Raw SQL (allowed): PostgreSQL full-text ranking (bound :q parameter).
const RANK = "ts_rank(v.searchVector, websearch_to_tsquery('simple', :q))";

@Injectable()
export class SearchService {
  constructor(@InjectRepository(Venue) private readonly venues: Repository<Venue>) {}

  /**
   * Postgres full-text search over name/description/city/address.
   * Meilisearch takes over for typo tolerance and ranking once the catalogue
   * outgrows a single city — the controller contract stays identical.
   */
  async search(dto: SearchDto) {
    const qb = selectAs(this.venues.createQueryBuilder('v'), {
      id: 'v.id',
      slug: 'v.slug',
      name: 'v.name',
      venue_type: 'v.venueType',
      city: 'v.city',
      country: 'v.country',
      age_min: 'v.ageMin',
      age_max: 'v.ageMax',
      price_range: 'v.priceRange',
      average_rating: 'v.averageRating',
      review_count: 'v.reviewCount',
      // Raw SQL (allowed): PostGIS point -> latitude / longitude.
      lat: 'ST_Y(v.location::geometry)',
      lng: 'ST_X(v.location::geometry)',
      rank: RANK,
    })
      .where('v.status = :status', { status: 'published' })
      .andWhere(MATCHES_QUERY, { q: dto.q });

    if (dto.city) {
      qb.andWhere('v.city ILIKE :city', { city: dto.city });
    }
    if (dto.venueType) {
      qb.andWhere('v.venueType = :venueType', { venueType: dto.venueType });
    }

    const rows = await qb
      .orderBy('rank', 'DESC')
      .addOrderBy('v.averageRating', 'DESC')
      .addOrderBy('v.reviewCount', 'DESC')
      .limit(dto.limit ?? 20)
      .getRawMany();

    return {
      query: dto.q,
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        venueType: row.venue_type,
        city: row.city,
        country: row.country,
        ageMin: row.age_min,
        ageMax: row.age_max,
        priceRange: row.price_range,
        averageRating: Number(row.average_rating),
        reviewCount: row.review_count,
        lat: row.lat,
        lng: row.lng,
        rank: Number(row.rank),
      })),
    };
  }
}
