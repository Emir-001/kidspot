/**
 * KidSpot — shared API contract types.
 * Both the NestJS API and the Flutter client (via a generated/kept-in-sync
 * Dart model layer) should agree on these shapes.
 */

export type UserRole = 'parent' | 'venue_owner' | 'admin';

export type ConsentStatus = 'not_required' | 'pending' | 'granted' | 'revoked';

export type VenueStatus = 'draft' | 'pending' | 'published' | 'suspended';

export type VenueType =
  | 'restaurant'
  | 'cafe'
  | 'park'
  | 'playground'
  | 'museum'
  | 'aquapark'
  | 'indoor_play'
  | 'zoo'
  | 'library'
  | 'other';

export type PriceRange = 'free' | 'low' | 'medium' | 'high';

export type ReviewStatus = 'pending' | 'published' | 'rejected';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export interface User {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  locale: string;
  /** true when the account passed the age gate (13+ or parental consent). */
  ageVerified: boolean;
  parentalConsent: ConsentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface VenuePhoto {
  id: string;
  url: string;
  sortOrder: number;
  moderationStatus: ModerationStatus;
}

export interface OpeningHours {
  /** 0 = Sunday … 6 = Saturday */
  dayOfWeek: number;
  opensAt: string; // "09:00"
  closesAt: string; // "18:00"
}

export interface VenueSummary {
  id: string;
  /** URL-safe, unique; usable in place of `id` on `GET /venues/:idOrSlug`. */
  slug: string;
  name: string;
  venueType: VenueType;
  /** Display name in the local spelling, e.g. "İstanbul", "London". */
  city: string;
  /** Neighbourhood / district ("semt"), e.g. "Kadıköy", "Camden"; null when unknown. */
  district: string | null;
  country: string; // ISO 3166-1 alpha-2
  ageMin: number;
  ageMax: number;
  priceRange: PriceRange;
  isIndoor: boolean;
  isOutdoor: boolean;
  lat: number;
  lng: number;
  distanceMeters: number | null;
  averageRating: number | null;
  reviewCount: number;
  isOpenNow: boolean | null;
  photoUrl: string | null;
  verified: boolean;
}

export interface VenueDetail extends VenueSummary {
  description: string | null;
  address: string;
  phone: string | null;
  website: string | null;
  hasParking: boolean;
  hasWc: boolean;
  hasBabyChanging: boolean;
  isAccessible: boolean;
  openingHours: OpeningHours[];
  photos: VenuePhoto[];
  status: VenueStatus;
  /** Category averages over published reviews; null when there are none. */
  categoryRatings: VenueCategoryRatings | null;
}

/**
 * Averages (1 decimal) of the optional per-category review ratings (1–5).
 * A field is null when no published review rated that category.
 */
export interface VenueCategoryRatings {
  cleanliness: number | null;
  fun: number | null;
  safety: number | null;
}

export type VenueSort = 'distance' | 'rating';

export interface Review {
  id: string;
  venueId: string;
  userId: string;
  authorName: string | null;
  overallRating: number;
  cleanlinessRating: number | null;
  funRating: number | null;
  safetyRating: number | null;
  comment: string | null;
  photos: string[];
  visitDate: string | null;
  helpfulCount: number;
  status: ReviewStatus;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
  requestId?: string;
}

export interface VenueSearchQuery {
  q?: string;
  /** City slug from `GET /cities` (city names are slugified too, e.g. "Istanbul"). */
  city?: string;
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  /** Single age (0–18): venues where ageMin <= age <= ageMax. */
  age?: number;
  /**
   * Age range (0–18, either bound optional): venues whose [ageMin, ageMax]
   * overlaps [ageFrom, ageTo]. ageFrom > ageTo -> 400.
   */
  ageFrom?: number;
  ageTo?: number;
  /**
   * Default: nearest first when lat/lng are given, then rating.
   * `distance` requires lat/lng (400 otherwise); `rating` = best rated first.
   */
  sort?: VenueSort;
  venueType?: VenueType;
  openNow?: boolean;
  priceRange?: PriceRange;
  page?: number;
  limit?: number;
}

export interface CreateVenueInput {
  name: string;
  description?: string;
  venueType: VenueType;
  ageMin?: number;
  ageMax?: number;
  lat: number;
  lng: number;
  address: string;
  city: string;
  country: string;
  phone?: string;
  website?: string;
  priceRange?: PriceRange;
  hasParking?: boolean;
  hasWc?: boolean;
  hasBabyChanging?: boolean;
  isAccessible?: boolean;
  isIndoor?: boolean;
  isOutdoor?: boolean;
}

export interface CreateReviewInput {
  overallRating: number;
  cleanlinessRating?: number;
  funRating?: number;
  safetyRating?: number;
  /** Minimum 20 characters — enforced by the API and the client. */
  comment?: string;
  photos?: string[];
  visitDate?: string;
}

/** Email comes from the verified JWT — never from the request body. */
export interface AuthSyncInput {
  displayName?: string;
  locale?: string;
  birthYear?: number;
  parentalConsentToken?: string;
}

export const MIN_REVIEW_COMMENT_LENGTH = 20;

/** `GET /cities` item — only cities with at least one published venue. */
export interface City {
  city: string;
  country: string; // ISO 3166-1 alpha-2
  slug: string;
  venueCount: number;
}

/** `POST /waitlist` body. `consent` must be `true` (KVKK/GDPR explicit consent). */
export interface WaitlistInput {
  email: string;
  city?: string;
  /** e.g. "tr", "en", "de", "en-GB" */
  locale?: string;
  consent: boolean;
}

/** `POST /waitlist` 201 response. A duplicate email returns 409 `ApiError`. */
export interface WaitlistEntry {
  email: string;
  city: string | null;
  locale: string | null;
  createdAt: string;
}
