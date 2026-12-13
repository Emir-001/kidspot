/**
 * Review form rules (mirrors `POST /venues/:id/reviews`): overall rating 1–5,
 * optional category ratings, comment ≥ 20 chars, optional past visit date,
 * up to 4 photos (JPEG/PNG/WebP, ≤ 5 MB each, checked before upload).
 */
import { MIN_REVIEW_COMMENT_LENGTH } from '@kidspot/shared-types';
import type { ReviewBody } from './account-api';

export const MIN_COMMENT_LENGTH = MIN_REVIEW_COMMENT_LENGTH;
/** Same cap as the API (`@MaxLength(4000)` in the review DTOs) and the DB `CHECK (char_length(comment) <= 4000)`. */
export const MAX_COMMENT_LENGTH = 4000;
export const MAX_REVIEW_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const CATEGORY_KEYS = ['cleanliness', 'fun', 'safety'] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export interface ReviewFormValues {
  /** 0 = not chosen yet. */
  overallRating: number;
  categories: Record<CategoryKey, number>;
  comment: string;
  /** `YYYY-MM-DD` or `''`. */
  visitDate: string;
}

export type ReviewFieldError =
  | 'ratingRequired'
  | 'commentRequired'
  | 'commentTooShort'
  | 'commentTooLong'
  | 'visitDateInvalid'
  | 'visitDateFuture';

export type ReviewErrors = Partial<Record<'overallRating' | 'comment' | 'visitDate', ReviewFieldError>>;

/** Local calendar date as `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function validateReview(values: ReviewFormValues, today: string = todayIso()): ReviewErrors {
  const errors: ReviewErrors = {};
  if (!Number.isInteger(values.overallRating) || values.overallRating < 1 || values.overallRating > 5) {
    errors.overallRating = 'ratingRequired';
  }
  const comment = values.comment.trim();
  if (comment.length === 0) errors.comment = 'commentRequired';
  else if (comment.length < MIN_COMMENT_LENGTH) errors.comment = 'commentTooShort';
  else if (comment.length > MAX_COMMENT_LENGTH) errors.comment = 'commentTooLong';
  if (values.visitDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.visitDate) || Number.isNaN(Date.parse(values.visitDate))) {
      errors.visitDate = 'visitDateInvalid';
    } else if (values.visitDate > today) {
      errors.visitDate = 'visitDateFuture';
    }
  }
  return errors;
}

export function buildReviewBody(values: ReviewFormValues, photos: string[]): ReviewBody {
  const body: ReviewBody = { overallRating: values.overallRating, comment: values.comment.trim(), photos };
  if (values.categories.cleanliness) body.cleanlinessRating = values.categories.cleanliness;
  if (values.categories.fun) body.funRating = values.categories.fun;
  if (values.categories.safety) body.safetyRating = values.categories.safety;
  if (values.visitDate) body.visitDate = values.visitDate;
  return body;
}

export type PhotoError = 'photoType' | 'photoSize' | 'photoCount';

/** Client-side check of one file before upload (the server checks again). */
export function checkPhotoFile(file: Pick<File, 'type' | 'size'>): PhotoError | null {
  if (!(ACCEPTED_PHOTO_TYPES as readonly string[]).includes(file.type)) return 'photoType';
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) return 'photoSize';
  return null;
}

/**
 * Splits newly picked files into accepted ones (respecting the 4-photo limit
 * given `existing` photos) and the first error to show, if any.
 */
export function selectPhotos<T extends Pick<File, 'type' | 'size'>>(
  picked: readonly T[],
  existing: number,
): { accepted: T[]; error: PhotoError | null } {
  const accepted: T[] = [];
  let error: PhotoError | null = null;
  for (const file of picked) {
    const problem = checkPhotoFile(file);
    if (problem) {
      error ??= problem;
      continue;
    }
    if (existing + accepted.length >= MAX_REVIEW_PHOTOS) {
      error ??= 'photoCount';
      continue;
    }
    accepted.push(file);
  }
  return { accepted, error };
}
