import { randomUUID } from 'node:crypto';

export const REVIEW_PHOTO_BUCKET = 'review-photos';
export const REVIEW_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const MAX_REVIEW_PHOTOS = 4;

export const REVIEW_PHOTO_CONTENT_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

export type ReviewPhotoContentType = keyof typeof REVIEW_PHOTO_CONTENT_TYPES;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** `<userId>/<venueId>/<random uuid>.<ext>` — the only object layout the API mints. */
export function reviewPhotoPath(
  userId: string,
  venueId: string,
  contentType: ReviewPhotoContentType,
): string {
  return `${userId}/${venueId}/${randomUUID()}.${REVIEW_PHOTO_CONTENT_TYPES[contentType]}`;
}

export function reviewPhotoPublicBase(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${REVIEW_PHOTO_BUCKET}`;
}

export function reviewPhotoPublicUrl(supabaseUrl: string, path: string): string {
  return `${reviewPhotoPublicBase(supabaseUrl)}/${path}`;
}

/**
 * Storage object path (`<userId>/<venueId>/<file>`) behind a review photo URL,
 * or null when the URL is not an object the API minted for this user and venue.
 */
export function reviewPhotoObjectPath(
  url: string,
  opts: { supabaseUrl: string; userId: string; venueId: string },
): string | null {
  if (!isAllowedReviewPhotoUrl(url, opts)) return null;
  return url.slice(reviewPhotoPublicBase(opts.supabaseUrl).length + 1);
}

/**
 * True only for public URLs of objects in the review-photos bucket of this
 * Supabase project that the API minted for this user and venue. Anything
 * else (other hosts, other buckets, other users' folders, query strings,
 * path tricks) is rejected.
 */
export function isAllowedReviewPhotoUrl(
  url: string,
  opts: { supabaseUrl: string; userId: string; venueId: string },
): boolean {
  const base = reviewPhotoPublicBase(opts.supabaseUrl);
  if (!url.startsWith(`${base}/`)) return false;

  const rest = url.slice(base.length + 1);
  const pattern = new RegExp(`^(${UUID})/(${UUID})/${UUID}\.(?:jpg|png|webp)$`, 'i');
  const match = pattern.exec(rest);
  if (!match) return false;

  return (
    match[1].toLowerCase() === opts.userId.toLowerCase() &&
    match[2].toLowerCase() === opts.venueId.toLowerCase()
  );
}
