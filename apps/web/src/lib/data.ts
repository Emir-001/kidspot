/**
 * Server-side data access. Every function tries the KidSpot API first and
 * falls back to bundled sample data (`fallback-data.ts`) when the API is
 * unreachable, errors, or returns a payload we cannot read. Results carry a
 * `source` so pages can show a "sample data" notice and avoid indexing it.
 */
import { cache } from 'react';
import { ApiHttpError, apiGet } from './api-client';
import { PAGE_SIZE } from './config';
import {
  getFallbackCities,
  getFallbackReviews,
  getFallbackVenue,
  queryFallbackVenues,
} from './fallback-data';
import { filtersToApiParams, type VenueFilters } from './filters';
import {
  normalizeCity,
  normalizePaginated,
  normalizeReview,
  normalizeVenueDetail,
  normalizeVenueSummary,
  extractItems,
} from './normalize';
import type { City, Paginated, Review, WebVenueDetail, WebVenueSummary, WithSource } from './types';

let warned = false;

/** Logs the first fallback per server process to keep build/dev output readable. */
function logFallback(what: string, error: unknown): void {
  if (!warned && process.env.NODE_ENV !== 'test') {
    warned = true;
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.warn(`[kidspot-web] ${what}: API unavailable, using sample data (${reason})`);
  }
}

export interface VenueListOptions {
  limit?: number;
  /** Skip the API (e.g. the city itself only exists in sample data). */
  fallbackOnly?: boolean;
  revalidate?: number;
}

/** True when the API rejected `ageFrom`/`ageTo` as unknown (API build older than the range filter). */
function rejectsAgeRange(error: unknown): boolean {
  if (!(error instanceof ApiHttpError) || error.status !== 400) return false;
  return /ageFrom|ageTo/.test(JSON.stringify(error.body ?? ''));
}

async function fetchVenuePage(filters: VenueFilters, limit: number, revalidate: number): Promise<unknown> {
  try {
    return await apiGet('/venues', { params: filtersToApiParams(filters, limit), revalidate });
  } catch (error) {
    // Transitional: retry with the single representative `age` the older API understands.
    if (filters.age && rejectsAgeRange(error)) {
      return apiGet('/venues', { params: filtersToApiParams(filters, limit, { legacyAge: true }), revalidate });
    }
    throw error;
  }
}

/** `GET /venues` with filters. */
export async function getVenueList(
  filters: VenueFilters,
  { limit = PAGE_SIZE, fallbackOnly = false, revalidate = 60 }: VenueListOptions = {},
): Promise<WithSource<Paginated<WebVenueSummary>>> {
  if (!fallbackOnly) {
    try {
      const payload = await fetchVenuePage(filters, limit, revalidate);
      return { data: normalizePaginated(payload, normalizeVenueSummary, limit), source: 'api' };
    } catch (error) {
      logFallback('venues', error);
    }
  }
  return { data: queryFallbackVenues(filters, { limit }), source: 'fallback' };
}

/** `GET /venues/:idOrSlug`. Returns `null` data when the venue does not exist anywhere. */
export const getVenue = cache(async (slug: string): Promise<WithSource<WebVenueDetail | null>> => {
  try {
    const venue = normalizeVenueDetail(await apiGet(`/venues/${encodeURIComponent(slug)}`, { revalidate: 300 }));
    if (venue.status === 'published') return { data: venue, source: 'api' };
  } catch (error) {
    // 404/400 = not in the API; anything else = API trouble. Both → try sample data.
    if (!(error instanceof ApiHttpError && (error.status === 404 || error.status === 400))) {
      logFallback(`venue ${slug}`, error);
    }
  }
  return { data: getFallbackVenue(slug), source: 'fallback' };
});

/**
 * `GET /venues/:id/reviews`. `data: null` means the reviews could not be
 * loaded (shown as an error state, while the venue itself still renders).
 */
export async function getVenueReviews(
  venue: Pick<WebVenueDetail, 'id' | 'slug'>,
  source: WithSource<unknown>['source'],
): Promise<WithSource<Paginated<Review> | null>> {
  if (source === 'fallback') return { data: getFallbackReviews(venue.id), source };
  try {
    const payload = await apiGet(`/venues/${encodeURIComponent(venue.id)}/reviews`, {
      params: { page: 1, limit: 20 },
      revalidate: 300,
    });
    return { data: normalizePaginated(payload, normalizeReview, 20), source: 'api' };
  } catch (error) {
    logFallback(`reviews ${venue.slug}`, error);
    return { data: null, source: 'api' };
  }
}

/** `GET /cities`. */
export const getCities = cache(async (): Promise<WithSource<City[]>> => {
  try {
    const payload = await apiGet('/cities', { revalidate: 3600 });
    return { data: extractItems(payload).map(normalizeCity), source: 'api' };
  } catch (error) {
    logFallback('cities', error);
    return { data: getFallbackCities(), source: 'fallback' };
  }
});

/** Single city by slug; sample cities stay reachable so statically generated pages resolve. */
export const getCity = cache(async (slug: string): Promise<WithSource<City | null>> => {
  const { data, source } = await getCities();
  const match = data.find((c) => c.slug === slug);
  if (match) return { data: match, source };
  const sample = getFallbackCities().find((c) => c.slug === slug) ?? null;
  return { data: sample, source: 'fallback' };
});

/** Venues for the sitemap: up to 10 API pages, else all sample venues. */
export async function getAllVenuesForSitemap(): Promise<WithSource<WebVenueSummary[]>> {
  const limit = 100;
  try {
    const items: WebVenueSummary[] = [];
    for (let page = 1; page <= 10; page += 1) {
      const payload = await apiGet('/venues', { params: { page, limit }, revalidate: 3600 });
      const result = normalizePaginated(payload, normalizeVenueSummary, limit);
      items.push(...result.items);
      if (!result.hasMore) break;
    }
    return { data: items, source: 'api' };
  } catch (error) {
    logFallback('sitemap venues', error);
    return { data: queryFallbackVenues({}, { limit: 1000 }).items, source: 'fallback' };
  }
}
