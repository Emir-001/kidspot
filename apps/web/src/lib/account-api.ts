/**
 * Authenticated (Supabase bearer token) calls to the KidSpot API from the
 * browser: profile sync, reviews, owner venues, uploads, export and account deletion.
 * Errors follow `{ statusCode, message, error, code? }`.
 */
import type { Review, User } from '@kidspot/shared-types';
import { API_URL } from './config';
import { getAccessToken } from './supabase/client';
import type { AuthSyncBody } from './auth/signup';
import type { ReviewPhotoItem } from './types';
import type { CreateVenueBody, UpdateVenueBody } from './venue-form';

export type AccountErrorKind =
  | 'unauthenticated'
  | 'ageRestricted'
  | 'profileIncomplete'
  | 'conflict'
  | 'emailInUse'
  | 'accountDeleted'
  | 'notFound'
  | 'invalid'
  | 'rateLimited'
  | 'network'
  | 'server';

export class AccountApiError extends Error {
  constructor(
    readonly kind: AccountErrorKind,
    readonly status: number,
    readonly code?: string,
  ) {
    super(`Account API error: ${kind} (${status})`);
    this.name = 'AccountApiError';
  }
}

export function errorKind(status: number, code?: string): AccountErrorKind {
  if (code === 'age_restricted') return 'ageRestricted';
  if (code === 'profile_incomplete') return 'profileIncomplete';
  if (code === 'email_in_use') return 'emailInUse';
  if (code === 'account_deleted') return 'accountDeleted';
  if (status === 401) return 'unauthenticated';
  if (status === 409) return 'conflict';
  if (status === 404) return 'notFound';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 429) return 'rateLimited';
  return 'server';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  fetchImpl?: typeof fetch;
  /** Override the session token (tests). */
  token?: string | null;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, fetchImpl = fetch } = options;
  const token = options.token !== undefined ? options.token : await getAccessToken();
  if (!token) throw new AccountApiError('unauthenticated', 401);

  let response: Response;
  try {
    response = await fetchImpl(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new AccountApiError('network', 0);
  }

  if (!response.ok) {
    let code: string | undefined;
    try {
      const payload = (await response.json()) as { code?: unknown };
      if (typeof payload?.code === 'string') code = payload.code;
    } catch {
      // no JSON body
    }
    throw new AccountApiError(errorKind(response.status, code), response.status, code);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** `GET /users/me` adds whether onboarding (age gate + consents) is done. */
export type Me = User & { onboarded?: boolean };

export const accountApi = {
  sync: (body: AuthSyncBody) => request<User>('/auth/sync', { method: 'POST', body }),
  me: () => request<Me>('/users/me'),
  myReviews: () => request<MyReview[] | { items: MyReview[] }>('/users/me/reviews').then(listItems),
  exportData: () => request<unknown>('/users/me/export'),
  deleteAccount: () => request<unknown>('/users/me', { method: 'DELETE' }),

  createReview: (venueId: string, body: ReviewBody) =>
    request<Review>(`/venues/${encodeURIComponent(venueId)}/reviews`, { method: 'POST', body }),
  updateReview: (reviewId: string, body: Partial<ReviewBody>) =>
    request<Review>(`/reviews/${encodeURIComponent(reviewId)}`, { method: 'PATCH', body }),
  deleteReview: (reviewId: string) => request<unknown>(`/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' }),
  markHelpful: (reviewId: string) =>
    request<{ helpfulCount?: number } | undefined>(`/reviews/${encodeURIComponent(reviewId)}/helpful`, {
      method: 'POST',
    }),
  report: (reviewId: string, reason: ReportReason) =>
    request<unknown>(`/reviews/${encodeURIComponent(reviewId)}/report`, { method: 'POST', body: { reason } }),

  /** Report a review photo (409 `already_reported` when this user already did). */
  reportPhoto: (photoId: string, reason: ReportReason) =>
    request<unknown>(`/review-photos/${encodeURIComponent(photoId)}/report`, { method: 'POST', body: { reason } }),

  /** Venues the user created, any status (`GET /users/me/venues`); parse with `myVenuesFromApi`. */
  myVenues: () => request<unknown>('/users/me/venues'),
  /** Venue detail with the viewer's token: owners/admins also get pending venues and `canEdit`. */
  venueForViewer: (idOrSlug: string) => request<unknown>(`/venues/${encodeURIComponent(idOrSlug)}`),
  /** New venue (`status: 'pending'` until an admin approves). */
  createVenue: (body: CreateVenueBody) => request<unknown>('/venues', { method: 'POST', body }),
  /** Changed fields + `version`; 409 `version_conflict` when someone saved first. */
  updateVenue: (venueId: string, body: UpdateVenueBody) =>
    request<unknown>(`/venues/${encodeURIComponent(venueId)}`, { method: 'PATCH', body }),

  /** Signed Storage upload ticket: PUT the file to `signedUrl`, then send `publicUrl` in `photos[]`. */
  photoUploadUrl: (venueId: string, contentType: string) =>
    request<{ signedUrl: string; publicUrl: string }>('/uploads/review-photo', {
      method: 'POST',
      body: { venueId, contentType },
    }),
};

function listItems<T>(payload: T[] | { items: T[] }): T[] {
  return Array.isArray(payload) ? payload : (payload?.items ?? []);
}

/** `GET /users/me/reviews` item; venue fields are used when the API sends them. */
export type MyReview = Review & {
  /** Every photo of the review with its moderation status (when the API sends it). */
  photoItems?: ReviewPhotoItem[];
  venueName?: string | null;
  venueSlug?: string | null;
  venue?: { id?: string; name?: string; slug?: string } | null;
};

export interface ReviewBody {
  overallRating: number;
  cleanlinessRating?: number;
  funRating?: number;
  safetyRating?: number;
  comment: string;
  visitDate?: string;
  photos?: string[];
}

export const REPORT_REASONS = ['spam', 'offensive', 'child_safety', 'inaccurate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** PUT a file to a signed Supabase Storage upload URL. */
export async function uploadToSignedUrl(uploadUrl: string, file: File, fetchImpl: typeof fetch = fetch): Promise<void> {
  let response: Response;
  try {
    response = await fetchImpl(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
      body: file,
    });
  } catch {
    throw new AccountApiError('network', 0);
  }
  if (!response.ok) throw new AccountApiError(errorKind(response.status), response.status);
}
