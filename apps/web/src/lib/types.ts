/**
 * Web-side data contract.
 *
 * Base shapes come from `@kidspot/shared-types`; the web needs a few extra
 * fields (slug, city slug, district, category ratings, cities) that are
 * defined here until they land in the shared package. `normalize.ts` maps raw
 * API payloads onto these types and fills sensible defaults when the API
 * omits a field.
 */
import type {
  OpeningHours,
  Paginated,
  PriceRange,
  Review,
  VenueDetail,
  VenuePhoto,
  VenueSummary,
  VenueType,
} from '@kidspot/shared-types';

export type { OpeningHours, Paginated, PriceRange, Review, VenuePhoto, VenueType };

/** A review photo with its id (for reporting) and moderation status. */
export interface ReviewPhotoItem {
  id: string;
  url: string;
  status: 'pending' | 'approved' | 'rejected';
}

/**
 * Review plus `photoItems`, which the API adds next to `photos` (URLs only).
 * Public lists carry approved photos only; the author's own views carry all.
 * Absent on older API versions and on sample data.
 */
export type WebReview = Review & { photoItems?: ReviewPhotoItem[] };

export type AgeRangeKey = '0-2' | '3-5' | '6-8' | '9-12';

export interface WebVenueExtras {
  /** URL slug; falls back to the venue id when the API does not provide one. */
  slug: string;
  /** City slug, e.g. `istanbul`. */
  citySlug: string;
  /** Neighbourhood / district, e.g. `Kadıköy`. */
  district: string | null;
}

export type WebVenueSummary = VenueSummary & WebVenueExtras;

export interface CategoryRatings {
  cleanliness: number | null;
  fun: number | null;
  safety: number | null;
}

export type WebVenueDetail = VenueDetail &
  WebVenueExtras & {
    /**
     * Per-category averages from the API (`GET /venues/:idOrSlug`). `null` when
     * the API does not send them; the page then derives them from reviews.
     */
    categoryRatings: CategoryRatings | null;
  };

/**
 * City as used by the web. The API (`GET /cities`) returns
 * `{ city, country, slug, venueCount }`; `normalizeCity` maps `city` → `name`.
 */
export interface City {
  slug: string;
  name: string;
  /** ISO 3166-1 alpha-2 */
  country: string;
  /** City centre, when known (sample data only for now). */
  lat: number | null;
  lng: number | null;
  venueCount: number;
}

/** Where a piece of data came from. `fallback` = bundled sample data. */
export type DataSource = 'api' | 'fallback';

export interface WithSource<T> {
  data: T;
  source: DataSource;
}

/** Body of `POST /waitlist`. */
export interface WaitlistRequest {
  email: string;
  city?: string;
  locale?: string;
  consent: true;
}
