/**
 * Moderation console calls to the KidSpot API (`/api/v1/admin/*`, Supabase
 * bearer token). The API answers 403 `{ code: 'admin_required' }` to anyone who
 * is not an admin. Types are local until `@kidspot/shared-types` ships `Admin*`.
 */
import { API_URL } from './config';
import { getAccessToken } from './supabase/client';

export type AdminErrorKind =
  | 'unauthenticated'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'invalid'
  | 'rateLimited'
  | 'network'
  | 'server';

export class AdminApiError extends Error {
  constructor(
    readonly kind: AdminErrorKind,
    readonly status: number,
    readonly code?: string,
  ) {
    super(`Admin API error: ${kind} (${status})`);
    this.name = 'AdminApiError';
  }
}

/** Maps an HTTP status (and optional API error `code`) to a UI-facing error kind. */
export function adminErrorKind(status: number, code?: string): AdminErrorKind {
  if (code === 'admin_required' || status === 403) return 'forbidden';
  if (status === 401) return 'unauthenticated';
  if (status === 404) return 'notFound';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 429) return 'rateLimited';
  return 'server';
}

export function adminErrorOf(error: unknown): AdminApiError {
  return error instanceof AdminApiError ? error : new AdminApiError('server', 500);
}

// --- Contract types ----------------------------------------------------------

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface AdminSummary {
  pendingReviews: number;
  pendingPhotos: number;
  pendingVenues: number;
  openReports: number;
}

export type AutoModerationReason = 'link' | 'contact' | 'profanity';

export interface AdminPhoto {
  id: string;
  reviewId: string;
  venueName: string;
  venueSlug: string;
  url: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface AdminReview {
  id: string;
  venueId: string;
  venueName: string;
  venueSlug: string;
  userId: string;
  authorName: string | null;
  overallRating: number;
  comment: string | null;
  photos: AdminPhoto[];
  status: 'pending' | 'published' | 'rejected';
  moderationReason: AutoModerationReason | null;
  reportCount: number;
  createdAt: string;
}

export interface AdminVenue {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string | null;
  venueType: string;
  status: 'pending' | 'published' | 'suspended' | 'draft';
  ownerUserId: string | null;
  ownerDisplayName: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AdminReportReason = 'spam' | 'offensive' | 'child_safety' | 'inaccurate' | 'other';

export interface AdminReport {
  id: string;
  targetType: 'review' | 'photo' | 'venue';
  targetId: string;
  reason: AdminReportReason;
  details: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  reporterId: string | null;
  createdAt: string;
  target: { title: string; url: string | null; status: string } | null;
}

export type ReviewDecision = 'approve' | 'reject';
export type PhotoDecision = 'approve' | 'reject';
export type VenueDecision = 'publish' | 'reject' | 'suspend';
export type ReportAction = 'dismiss' | 'remove_content';

// --- Transport ---------------------------------------------------------------

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  params?: Record<string, string | number | undefined>;
  fetchImpl?: typeof fetch;
  /** Override the session token (tests). */
  token?: string | null;
}

export async function adminRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, params, fetchImpl = fetch } = options;
  const token = options.token !== undefined ? options.token : await getAccessToken();
  if (!token) throw new AdminApiError('unauthenticated', 401);

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const qs = query.toString();

  let response: Response;
  try {
    response = await fetchImpl(`${API_URL}${path}${qs ? `?${qs}` : ''}`, {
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
    throw new AdminApiError('network', 0);
  }

  if (!response.ok) {
    let code: string | undefined;
    try {
      const payload = (await response.json()) as { code?: unknown };
      if (typeof payload?.code === 'string') code = payload.code;
    } catch {
      // no JSON body
    }
    throw new AdminApiError(adminErrorKind(response.status, code), response.status, code);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface ListQuery {
  status?: string;
  page?: number;
  limit?: number;
}

const enc = encodeURIComponent;
const note = (value?: string) => (value?.trim() ? { note: value.trim() } : {});

export const adminApi = {
  summary: () => adminRequest<AdminSummary>('/admin/moderation/summary'),

  reviews: (q: ListQuery) => adminRequest<Page<AdminReview>>('/admin/reviews', { params: { ...q } }),
  decideReview: (id: string, decision: ReviewDecision, noteText?: string) =>
    adminRequest<AdminReview>(`/admin/reviews/${enc(id)}/decision`, {
      method: 'POST',
      body: { decision, ...note(noteText) },
    }),

  photos: (q: ListQuery) => adminRequest<Page<AdminPhoto>>('/admin/photos', { params: { ...q } }),
  decidePhoto: (id: string, decision: PhotoDecision) =>
    adminRequest<AdminPhoto>(`/admin/photos/${enc(id)}/decision`, { method: 'POST', body: { decision } }),

  venues: (q: ListQuery) => adminRequest<Page<AdminVenue>>('/admin/venues', { params: { ...q } }),
  decideVenue: (id: string, decision: VenueDecision, noteText?: string) =>
    adminRequest<AdminVenue>(`/admin/venues/${enc(id)}/decision`, {
      method: 'POST',
      body: { decision, ...note(noteText) },
    }),

  reports: (q: ListQuery) => adminRequest<Page<AdminReport>>('/admin/reports', { params: { ...q } }),
  resolveReport: (id: string, action: ReportAction, noteText?: string) =>
    adminRequest<AdminReport>(`/admin/reports/${enc(id)}/resolve`, {
      method: 'POST',
      body: { action, ...note(noteText) },
    }),
};
