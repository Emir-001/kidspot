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

/**
 * Statuses the API returns. The database also has `removed` (author deleted
 * their account); such reviews are never returned by any endpoint.
 */
export type ReviewStatus = 'pending' | 'published' | 'rejected';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export interface User {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  locale: string;
  /** true when the account passed the 18+ age gate (POST /auth/sync). */
  ageVerified: boolean;
  parentalConsent: ConsentStatus;
  /**
   * Finished onboarding (age gate + consents). `false` → send the user to
   * onboarding. A user with no profile at all gets 404 `profile_incomplete`
   * from `GET /users/me`.
   */
  onboarded: boolean;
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
  /** Optimistic-locking counter; send it back in `PATCH /venues/:id` (stale -> 409 `version_conflict`). */
  version: number;
  /** true when the signed-in viewer owns the venue or is an admin (may PATCH it); false for anonymous. */
  canEdit: boolean;
}

/** One row of `GET /users/me/venues`: the caller's own venues, any status. */
export interface MyVenueItem {
  id: string;
  slug: string;
  name: string;
  city: string;
  venueType: VenueType;
  status: VenueStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** `GET /users/me/venues`: newest first, at most 100 items (no pagination). */
export interface MyVenuesResponse {
  items: MyVenueItem[];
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
  /**
   * Public lists: approved photos only. The author's own views (`GET /users/me/reviews`,
   * POST/PATCH responses) also include their `pending` photos (never `rejected` ones).
   */
  photos: string[];
  /** Same photos with ids (for `POST /review-photos/:id/report`) and moderation status. */
  photoItems?: ReviewPhotoItem[];
  visitDate: string | null;
  helpfulCount: number;
  status: ReviewStatus;
  createdAt: string;
}

/** `rejected` only appears in the author's own views (the object is deleted). */
export interface ReviewPhotoItem {
  id: string;
  url: string;
  status: ModerationStatus;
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
  /** Machine-readable reason, present on errors clients branch on. */
  code?: ApiErrorCode;
  requestId?: string;
}

/**
 * - `age_restricted` (403, POST /auth/sync): under 18; profile and auth user deleted.
 * - `profile_incomplete` (404 on GET/PATCH /users/me, GET /users/me/export,
 *   GET /users/me/reviews; 403 on write endpoints): call POST /auth/sync first.
 * - `invalid_birth_year` (400): birthYear in the future.
 * - `email_required` (400): the access token has no email claim.
 * - `email_in_use` (409): another profile owns this email.
 * - `account_deleted` (410, POST /auth/sync): the profile was deleted.
 * - `review_exists` (409): one review per venue; edit with PATCH /reviews/:id.
 * - `invalid_photo_url` (400): photos[] must come from POST /uploads/review-photo.
 * - `supabase_unavailable` (503) / `storage_unavailable` (502): server-side Supabase problem.
 * - `admin_required` (403, every `/admin/*` route): caller is not an onboarded admin.
 * - `cannot_change_own_role` (403, `POST /admin/users/:id/role`).
 * - `photo_rejected` (409, photo decision): a rejected photo was deleted and cannot be approved.
 * - `report_closed` (409, report resolve): the report is already resolved/dismissed.
 * - `already_reported` (409, review/photo report): the caller already reported this target.
 */
export type ApiErrorCode =
  | 'age_restricted'
  | 'profile_incomplete'
  | 'invalid_birth_year'
  | 'email_required'
  | 'email_in_use'
  | 'account_deleted'
  | 'review_exists'
  | 'invalid_photo_url'
  | 'supabase_unavailable'
  | 'storage_unavailable'
  | 'admin_required'
  | 'cannot_change_own_role'
  | 'photo_rejected'
  | 'report_closed'
  | 'already_reported';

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
  /**
   * Up to `MAX_REVIEW_PHOTOS` `UploadTicket.publicUrl` values minted for this
   * user and venue; any other URL → 400 `invalid_photo_url`.
   */
  photos?: string[];
  visitDate?: string;
}

/** `PATCH /reviews/:id` body (author only). Omitted fields keep their value. */
export type UpdateReviewInput = Partial<CreateReviewInput>;

/** `GET /users/me/reviews` item: the caller's reviews in every status. */
export interface MyReview extends Review {
  venueName: string;
  venueSlug: string;
}

export const MAX_REVIEW_PHOTOS = 4;

/**
 * Minimum age for a KidSpot account. Only the birth year is collected, so the
 * API uses the worst case: `currentYear - birthYear - 1 >= MIN_USER_AGE`
 * (in 2026: born 2007 or earlier).
 */
export const MIN_USER_AGE = 18;

/**
 * `POST /auth/sync` body (onboarding). Email comes from the verified JWT.
 * Not certainly 18+ (see `MIN_USER_AGE`) → 403 `age_restricted`. 200 → `User` with `onboarded: true`.
 */
export interface SyncProfileInput {
  birthYear: number;
  displayName?: string;
  locale?: string;
  acceptTerms: true;
  acceptPrivacy: true;
  /** Omit to record no marketing choice; `false` records an explicit opt-out. */
  marketingOptIn?: boolean;
  /** Version of the accepted terms/privacy texts, e.g. "2026-11-01" (max 20 chars). */
  policyVersion: string;
}

export type ReviewPhotoContentType = 'image/jpeg' | 'image/png' | 'image/webp';

/** `POST /uploads/review-photo` body. */
export interface ReviewPhotoUploadInput {
  venueId: string;
  contentType: ReviewPhotoContentType;
}

/**
 * `POST /uploads/review-photo` 201 response. Upload with
 * `PUT signedUrl` (header `Content-Type: contentType`, body = file bytes) or
 * supabase-js `storage.from(bucket).uploadToSignedUrl(path, token, file)`,
 * then send `publicUrl` in the review's `photos[]`.
 */
export interface UploadTicket {
  bucket: 'review-photos';
  path: string;
  signedUrl: string;
  token: string;
  publicUrl: string;
  contentType: ReviewPhotoContentType;
  /** 5 MB, enforced by the bucket. */
  maxBytes: number;
  expiresInSeconds: number;
}

/**
 * `DELETE /users/me` response. `scheduledFor` is null when there was no profile.
 * The user's reviews become `removed` immediately (gone from public lists and
 * venue ratings); `photosDeleted` covers their review-photos objects.
 */
export interface DeleteAccountResult {
  scheduledFor: string | null;
  authUserDeleted: boolean;
  photosDeleted: boolean;
}

/**
 * @deprecated Replaced by `SyncProfileInput` (18+ only, no parental consent).
 * The API now rejects `parentalConsentToken` with 400.
 */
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

// ── Admin / moderation (`/api/v1/admin/*`, onboarded role='admin' only) ──────

/** `GET /admin/moderation/summary` */
export interface AdminModerationSummary {
  pendingReviews: number;
  pendingPhotos: number;
  pendingVenues: number;
  openReports: number;
}

export interface AdminPhoto {
  id: string;
  reviewId: string;
  venueName: string;
  venueSlug: string;
  /** Viewable by admins (the review-photos bucket is public). */
  url: string;
  status: ModerationStatus;
  createdAt: string;
}

/** Why automatic moderation held a review back (`null`: not held by it). */
export type ReviewModerationReason = 'link' | 'contact' | 'profanity';

export interface AdminReview {
  id: string;
  venueId: string;
  venueName: string;
  venueSlug: string;
  userId: string;
  authorName: string;
  overallRating: number;
  comment: string | null;
  /** Every photo of the review, whatever its status. */
  photos: AdminPhoto[];
  status: ReviewStatus;
  moderationReason: ReviewModerationReason | null;
  /** All reports ever filed against the review (open or closed). */
  reportCount: number;
  createdAt: string;
}

export interface AdminVenue {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string | null;
  venueType: VenueType;
  status: VenueStatus;
  ownerUserId: string | null;
  ownerDisplayName: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReportTargetType = 'review' | 'photo' | 'venue';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface AdminReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: 'spam' | 'offensive' | 'child_safety' | 'inaccurate' | 'other';
  details: string | null;
  status: ReportStatus;
  /** null after the reporter's account was purged. */
  reporterId: string | null;
  createdAt: string;
  /** null when the target no longer exists. `url`: web path (`/mekan/<slug>`) or the photo URL. */
  target: { title: string; url: string | null; status: string } | null;
}

/** `POST /admin/reviews/:id/decision` body: approve → published, reject → rejected. */
export interface AdminReviewDecisionInput {
  decision: 'approve' | 'reject';
  note?: string;
}

/** `POST /admin/photos/:id/decision` body: reject also deletes the storage object. */
export interface AdminPhotoDecisionInput {
  decision: 'approve' | 'reject';
  note?: string;
}

/** `POST /admin/venues/:id/decision` body: publish → published, suspend → suspended, reject → draft. */
export interface AdminVenueDecisionInput {
  decision: 'publish' | 'reject' | 'suspend';
  note?: string;
}

/** `POST /admin/reports/:id/resolve` body. */
export interface AdminResolveReportInput {
  action: 'dismiss' | 'remove_content';
  note?: string;
}

/** `POST /admin/users/:id/role` body / response. An admin cannot change their own role. */
export interface AdminSetRoleInput {
  role: UserRole;
}

export interface AdminUserRole {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
}

/** `POST /review-photos/:id/report` body (same as the review report). */
export interface ReportPhotoInput {
  reason: 'spam' | 'offensive' | 'child_safety' | 'inaccurate' | 'other';
  details?: string;
}
