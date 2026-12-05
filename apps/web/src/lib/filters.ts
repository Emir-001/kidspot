/**
 * Explore filters <-> URL query <-> API query.
 *
 * URL keys are short and shared by both locales so links survive a language
 * switch (`/kesfet?…` ⇄ `/en/explore?…`):
 *   /kesfet?sehir=istanbul&tur=museum&yas=3-5&acik=1&fiyat=free&q=kadikoy&lat=41.043&lng=29.009&sayfa=2
 *
 * API keys follow the backend contract:
 *   GET /venues?city=istanbul&venueType=museum&ageFrom=3&ageTo=5&openNow=true&priceRange=free&q=…
 *       &lat=41.043&lng=29.009&radiusMeters=5000&page=2&limit=24
 * Age bands are sent as a range (overlap match).
 */
import { defaultLocale, type Locale } from '@/i18n/config';
import { routes } from '@/i18n/routes';
import { PAGE_SIZE } from './config';
import { AGE_RANGES, AGE_RANGE_KEYS, PRICE_RANGES, VENUE_TYPES } from './venue-meta';
import type { AgeRangeKey, PriceRange, VenueType } from './types';

/** A point the user shared via "Near me". */
export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Search radius for "Near me". */
export const NEARBY_RADIUS_METERS = 5000;

export interface VenueFilters {
  city?: string;
  venueType?: VenueType;
  age?: AgeRangeKey;
  openNow?: boolean;
  priceRange?: PriceRange;
  q?: string;
  near?: GeoPoint;
  page?: number;
}

export const FILTER_URL_KEYS = {
  city: 'sehir',
  venueType: 'tur',
  age: 'yas',
  openNow: 'acik',
  priceRange: 'fiyat',
  q: 'q',
  lat: 'lat',
  lng: 'lng',
  page: 'sayfa',
} as const satisfies Record<Exclude<keyof VenueFilters, 'near'> | 'lat' | 'lng', string>;

/**
 * Coordinates are rounded to 3 decimals (~100 m) before they reach the URL:
 * precise enough for a 5 km search, coarse enough not to pinpoint a home.
 */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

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

  const lat = Number(read(params, FILTER_URL_KEYS.lat));
  const lng = Number(read(params, FILTER_URL_KEYS.lng));
  if (
    read(params, FILTER_URL_KEYS.lat) !== undefined &&
    read(params, FILTER_URL_KEYS.lng) !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    filters.near = { lat: roundCoordinate(lat), lng: roundCoordinate(lng) };
  }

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
  if (filters.near) {
    params.set(FILTER_URL_KEYS.lat, String(roundCoordinate(filters.near.lat)));
    params.set(FILTER_URL_KEYS.lng, String(roundCoordinate(filters.near.lng)));
  }
  if (filters.page && filters.page > 1) params.set(FILTER_URL_KEYS.page, String(filters.page));
  return params.toString();
}

/** Explore page href (`/kesfet` or `/en/explore`) for the given filters. */
export function exploreHref(filters: VenueFilters = {}, locale: Locale = defaultLocale): string {
  const base = routes(locale).explore;
  const qs = filtersToQueryString(filters);
  return qs ? `${base}?${qs}` : base;
}

/** Filters → query for `GET /venues`. */
export function filtersToApiParams(filters: VenueFilters, limit = PAGE_SIZE): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.city) params.set('city', filters.city);
  if (filters.venueType) params.set('venueType', filters.venueType);
  if (filters.age) {
    const band = AGE_RANGES[filters.age];
    params.set('ageFrom', String(band.min));
    params.set('ageTo', String(band.max));
  }
  if (filters.openNow) params.set('openNow', 'true');
  if (filters.priceRange) params.set('priceRange', filters.priceRange);
  if (filters.q) params.set('q', filters.q);
  if (filters.near) {
    params.set('lat', String(filters.near.lat));
    params.set('lng', String(filters.near.lng));
    params.set('radiusMeters', String(NEARBY_RADIUS_METERS));
  }
  params.set('page', String(filters.page ?? 1));
  params.set('limit', String(limit));
  return params;
}

export function hasActiveFilters(filters: VenueFilters): boolean {
  return Boolean(
    filters.city ||
      filters.venueType ||
      filters.age ||
      filters.openNow ||
      filters.priceRange ||
      filters.q ||
      filters.near,
  );
}

/**
 * Explore list/map view. Not a filter (it does not change the results), so it
 * is kept out of `VenueFilters` and of the API query, but it lives in the URL
 * so the mobile bottom bar can deep-link to the map: `/kesfet?gorunum=harita`.
 */
export type ExploreView = 'list' | 'map';
export const VIEW_URL_KEY = 'gorunum';
const MAP_VIEW_VALUE = 'harita';

export function parseView(params: RawParams): ExploreView {
  return read(params, VIEW_URL_KEY) === MAP_VIEW_VALUE ? 'map' : 'list';
}

/** `exploreHref` plus the view (list is the default and is omitted). */
export function exploreViewHref(filters: VenueFilters, locale: Locale = defaultLocale, view: ExploreView = 'list'): string {
  const href = exploreHref(filters, locale);
  if (view !== 'map') return href;
  return `${href}${href.includes('?') ? '&' : '?'}${VIEW_URL_KEY}=${MAP_VIEW_VALUE}`;
}
