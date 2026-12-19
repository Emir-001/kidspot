/**
 * Defensive mapping from raw API JSON to the web data contract. The API is
 * evolving in parallel, so missing optional fields get safe defaults instead
 * of crashing a page. A payload without the essentials (id, name, coordinates)
 * is rejected so the caller can fall back to sample data.
 */
import { PRICE_RANGES, VENUE_TYPES } from './venue-meta';
import { slugify } from './text';
import type {
  CategoryRatings,
  City,
  OpeningHours,
  Paginated,
  PriceRange,
  ReviewPhotoItem,
  VenuePhoto,
  VenueType,
  WebReview,
  WebVenueDetail,
  WebVenueSummary,
} from './types';

type Raw = Record<string, unknown>;

export class InvalidPayloadError extends Error {
  constructor(what: string) {
    super(`Unexpected API payload: ${what}`);
    this.name = 'InvalidPayloadError';
  }
}

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);

function venueType(v: unknown): VenueType {
  return typeof v === 'string' && (VENUE_TYPES as readonly string[]).includes(v) ? (v as VenueType) : 'other';
}

function priceRange(v: unknown): PriceRange {
  return typeof v === 'string' && (PRICE_RANGES as readonly string[]).includes(v) ? (v as PriceRange) : 'medium';
}

/** Accepts `T[]`, `{ items: T[] }` or `{ data: T[] }`. */
export function extractItems(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (isObject(payload)) {
    if (Array.isArray(payload.items)) return payload.items;
    if (Array.isArray(payload.data)) return payload.data;
  }
  throw new InvalidPayloadError('expected a list');
}

export function normalizeVenueSummary(raw: unknown): WebVenueSummary {
  if (!isObject(raw)) throw new InvalidPayloadError('venue is not an object');
  const id = str(raw.id);
  const name = str(raw.name);
  const lat = num(raw.lat ?? raw.latitude);
  const lng = num(raw.lng ?? raw.longitude);
  if (!id || !name || lat === null || lng === null) throw new InvalidPayloadError('venue essentials missing');
  const city = str(raw.city) ?? '';
  return {
    id,
    slug: str(raw.slug) ?? id,
    name,
    venueType: venueType(raw.venueType),
    city,
    citySlug: str(raw.citySlug) ?? slugify(city),
    district: str(raw.district),
    country: str(raw.country) ?? 'TR',
    ageMin: num(raw.ageMin) ?? 0,
    ageMax: num(raw.ageMax) ?? 12,
    priceRange: priceRange(raw.priceRange),
    isIndoor: bool(raw.isIndoor),
    isOutdoor: bool(raw.isOutdoor),
    lat,
    lng,
    distanceMeters: num(raw.distanceMeters),
    averageRating: num(raw.averageRating),
    reviewCount: num(raw.reviewCount) ?? 0,
    isOpenNow: typeof raw.isOpenNow === 'boolean' ? raw.isOpenNow : null,
    photoUrl: str(raw.photoUrl),
    verified: bool(raw.verified),
  };
}

function normalizeHours(raw: unknown): OpeningHours[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((h): OpeningHours[] => {
    if (!isObject(h)) return [];
    const dayOfWeek = num(h.dayOfWeek);
    const opensAt = str(h.opensAt);
    const closesAt = str(h.closesAt);
    if (dayOfWeek === null || !opensAt || !closesAt) return [];
    return [{ dayOfWeek, opensAt: opensAt.slice(0, 5), closesAt: closesAt.slice(0, 5) }];
  });
}

function normalizePhotos(raw: unknown): VenuePhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((p, index): VenuePhoto[] => {
      if (!isObject(p)) return [];
      const url = str(p.url);
      if (!url) return [];
      const status = p.moderationStatus;
      return [
        {
          id: str(p.id) ?? `photo-${index}`,
          url,
          sortOrder: num(p.sortOrder) ?? index,
          moderationStatus: status === 'pending' || status === 'rejected' ? status : 'approved',
        },
      ];
    })
    .filter((p) => p.moderationStatus === 'approved')
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * `categoryRatings: { cleanliness, fun, safety } | null`. Older payloads may
 * carry flat `avgCleanliness`-style fields instead; anything else → `null`.
 */
function normalizeCategoryRatings(raw: Raw): CategoryRatings | null {
  const source = isObject(raw.categoryRatings) ? raw.categoryRatings : raw;
  const ratings: CategoryRatings = {
    cleanliness: num(source.cleanliness ?? source.avgCleanliness ?? source.cleanlinessRating),
    fun: num(source.fun ?? source.avgFun ?? source.funRating),
    safety: num(source.safety ?? source.avgSafety ?? source.safetyRating),
  };
  const any = ratings.cleanliness !== null || ratings.fun !== null || ratings.safety !== null;
  return isObject(raw.categoryRatings) || any ? ratings : null;
}

export function normalizeVenueDetail(raw: unknown): WebVenueDetail {
  const summary = normalizeVenueSummary(raw);
  const r = raw as Raw;
  const status = r.status;
  return {
    ...summary,
    description: str(r.description),
    address: str(r.address) ?? [summary.district, summary.city].filter(Boolean).join(', '),
    phone: str(r.phone),
    website: str(r.website),
    hasParking: bool(r.hasParking),
    hasWc: bool(r.hasWc),
    hasBabyChanging: bool(r.hasBabyChanging),
    isAccessible: bool(r.isAccessible),
    openingHours: normalizeHours(r.openingHours),
    photos: normalizePhotos(r.photos),
    status: status === 'draft' || status === 'pending' || status === 'suspended' ? status : 'published',
    categoryRatings: normalizeCategoryRatings(r),
    version: num(r.version) ?? 1,
    // Server-side fetches are anonymous, so this is false on static pages; owners check it in the browser.
    canEdit: r.canEdit === true,
  };
}

function photoItems(raw: unknown): ReviewPhotoItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items: ReviewPhotoItem[] = [];
  for (const item of raw) {
    if (!isObject(item)) continue;
    const id = str(item.id);
    const url = str(item.url);
    if (!id || !url) continue;
    items.push({ id, url, status: item.status === 'pending' || item.status === 'rejected' ? item.status : 'approved' });
  }
  return items;
}

export function normalizeReview(raw: unknown): WebReview {
  if (!isObject(raw)) throw new InvalidPayloadError('review is not an object');
  const id = str(raw.id);
  const overall = num(raw.overallRating);
  if (!id || overall === null) throw new InvalidPayloadError('review essentials missing');
  return {
    id,
    venueId: str(raw.venueId) ?? '',
    userId: str(raw.userId) ?? '',
    authorName: str(raw.authorName),
    overallRating: overall,
    cleanlinessRating: num(raw.cleanlinessRating),
    funRating: num(raw.funRating),
    safetyRating: num(raw.safetyRating),
    comment: str(raw.comment),
    photos: Array.isArray(raw.photos) ? raw.photos.filter((p): p is string => typeof p === 'string') : [],
    visitDate: str(raw.visitDate),
    helpfulCount: num(raw.helpfulCount) ?? 0,
    // Public lists only contain published reviews; the author's own may be pending/rejected.
    status: raw.status === 'pending' || raw.status === 'rejected' ? raw.status : 'published',
    createdAt: str(raw.createdAt) ?? new Date(0).toISOString(),
    ...(Array.isArray(raw.photoItems) ? { photoItems: photoItems(raw.photoItems) } : {}),
  };
}

export function normalizeCity(raw: unknown): City {
  if (!isObject(raw)) throw new InvalidPayloadError('city is not an object');
  const name = str(raw.name) ?? str(raw.city);
  if (!name) throw new InvalidPayloadError('city name missing');
  return {
    slug: str(raw.slug) ?? slugify(name),
    name,
    country: str(raw.country) ?? 'TR',
    lat: num(raw.lat),
    lng: num(raw.lng),
    venueCount: num(raw.venueCount) ?? 0,
  };
}

export function normalizePaginated<T>(
  payload: unknown,
  mapItem: (raw: unknown) => T,
  fallbackLimit: number,
): Paginated<T> {
  const items = extractItems(payload).map(mapItem);
  const meta = isObject(payload) ? payload : {};
  const page = num(meta.page) ?? 1;
  const limit = num(meta.limit) ?? fallbackLimit;
  const total = num(meta.total) ?? items.length;
  return {
    items,
    page,
    limit,
    total,
    hasMore: typeof meta.hasMore === 'boolean' ? meta.hasMore : page * limit < total,
  };
}
