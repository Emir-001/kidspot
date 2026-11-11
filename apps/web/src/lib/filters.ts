/**
 * Explore filters <-> URL query <-> API query.
 *
 * URL keys are Turkish and short so shared links stay readable:
 *   /kesfet?sehir=istanbul&tur=museum&yas=3-5&acik=1&fiyat=free&q=kadikoy&sayfa=2
 *
 * API keys follow the backend contract:
 *   GET /venues?city=istanbul&venueType=museum&age=4&openNow=true&priceRange=free&q=…&page=2&limit=24
 * (`age` is the representative age of the selected band, see `AGE_RANGES`).
 */
import { PAGE_SIZE } from './config';
import { AGE_RANGES, AGE_RANGE_KEYS, PRICE_RANGES, VENUE_TYPES } from './venue-meta';
import type { AgeRangeKey, PriceRange, VenueType } from './types';

export interface VenueFilters {
  city?: string;
  venueType?: VenueType;
  age?: AgeRangeKey;
  openNow?: boolean;
  priceRange?: PriceRange;
  q?: string;
  page?: number;
}

export const FILTER_URL_KEYS = {
  city: 'sehir',
  venueType: 'tur',
  age: 'yas',
  openNow: 'acik',
  priceRange: 'fiyat',
  q: 'q',
  page: 'sayfa',
} as const satisfies Record<keyof VenueFilters, string>;

type RawParams =
  | URLSearchParams
  | FormData
  | Record<string, string | string[] | undefined>;

function read(params: RawParams, key: string): string | undefined {
  let value: unknown;
  if (params instanceof URLSearchParams || (typeof FormData !== 'undefined' && params instanceof FormData)) {
    value = params.get(key);
  } else {
    value = (params as Record<string, string | string[] | undefined>)[key];
  }
  if (Array.isArray(value)) value = value[0];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

const CITY_SLUG = /^[a-z0-9-]{1,64}$/;

/** Parses untrusted URL/form input. Unknown or malformed values are dropped. */
export function parseFilters(params: RawParams): VenueFilters {
  const filters: VenueFilters = {};

  const city = read(params, FILTER_URL_KEYS.city)?.toLowerCase();
  if (city && CITY_SLUG.test(city)) filters.city = city;

  const venueType = read(params, FILTER_URL_KEYS.venueType);
  if (venueType && (VENUE_TYPES as readonly string[]).includes(venueType)) {
    filters.venueType = venueType as VenueType;
  }

  const age = read(params, FILTER_URL_KEYS.age);
  if (age && (AGE_RANGE_KEYS as string[]).includes(age)) filters.age = age as AgeRangeKey;

  const openNow = read(params, FILTER_URL_KEYS.openNow);
  if (openNow === '1' || openNow === 'true' || openNow === 'on') filters.openNow = true;

  const price = read(params, FILTER_URL_KEYS.priceRange);
  if (price && (PRICE_RANGES as readonly string[]).includes(price)) filters.priceRange = price as PriceRange;

  const q = read(params, FILTER_URL_KEYS.q);
  if (q) filters.q = q.slice(0, 120);

  const page = Number(read(params, FILTER_URL_KEYS.page));
  if (Number.isInteger(page) && page > 1 && page <= 1000) filters.page = page;

  return filters;
}

/** Filters → URL query string (without `?`). Stable key order; defaults omitted. */
export function filtersToQueryString(filters: VenueFilters): string {
  const params = new URLSearchParams();
  if (filters.city) params.set(FILTER_URL_KEYS.city, filters.city);
  if (filters.venueType) params.set(FILTER_URL_KEYS.venueType, filters.venueType);
  if (filters.age) params.set(FILTER_URL_KEYS.age, filters.age);
  if (filters.openNow) params.set(FILTER_URL_KEYS.openNow, '1');
  if (filters.priceRange) params.set(FILTER_URL_KEYS.priceRange, filters.priceRange);
  if (filters.q) params.set(FILTER_URL_KEYS.q, filters.q);
  if (filters.page && filters.page > 1) params.set(FILTER_URL_KEYS.page, String(filters.page));
  return params.toString();
}

/** `/kesfet` href for the given filters. */
export function exploreHref(filters: VenueFilters = {}): string {
  const qs = filtersToQueryString(filters);
  return qs ? `/kesfet?${qs}` : '/kesfet';
}

/** Filters → query for `GET /venues`. */
export function filtersToApiParams(filters: VenueFilters, limit = PAGE_SIZE): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.city) params.set('city', filters.city);
  if (filters.venueType) params.set('venueType', filters.venueType);
  if (filters.age) params.set('age', String(AGE_RANGES[filters.age].age));
  if (filters.openNow) params.set('openNow', 'true');
  if (filters.priceRange) params.set('priceRange', filters.priceRange);
  if (filters.q) params.set('q', filters.q);
  params.set('page', String(filters.page ?? 1));
  params.set('limit', String(limit));
  return params;
}

export function hasActiveFilters(filters: VenueFilters): boolean {
  return Boolean(
    filters.city || filters.venueType || filters.age || filters.openNow || filters.priceRange || filters.q,
  );
}
