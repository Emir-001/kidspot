import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { SearchDto } from './dto/search.dto';

@Injectable()
export class SearchService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Postgres full-text search over name/description/city/address.
   * Meilisearch takes over for typo tolerance and ranking once the catalogue
   * outgrows a single city — the controller contract stays identical.
   */
  async search(dto: SearchDto) {
    const values: unknown[] = [dto.q];
    const conditions: string[] = [
      "v.status = 'published'",
      'v.search_vector @@ websearch_to_tsquery(\'simple\', $1)',
    ];

    if (dto.city) {
      values.push(dto.city);
      conditions.push(`v.city ILIKE $${values.length}`);
    }
    if (dto.venueType) {
      values.push(dto.venueType);
      conditions.push(`v.venue_type = $${values.length}`);
    }

    values.push(dto.limit ?? 20);

    const { rows } = await this.db.query(
      `SELECT v.id, v.slug, v.name, v.venue_type, v.city, v.country,
              v.age_min, v.age_max, v.price_range, v.average_rating, v.review_count,
              ST_Y(v.location::geometry) AS lat, ST_X(v.location::geometry) AS lng,
              ts_rank(v.search_vector, websearch_to_tsquery('simple', $1)) AS rank
       FROM venues v
       WHERE ${conditions.join(' AND ')}
       ORDER BY rank DESC, v.average_rating DESC, v.review_count DESC
       LIMIT $${values.length}`,
      values,
    );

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
