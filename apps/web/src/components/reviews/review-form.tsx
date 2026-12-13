'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Info, LoaderCircle, X } from 'lucide-react';
import type { Review } from '@kidspot/shared-types';
import { getDictionary, type Locale } from '@/i18n';
import { AccountApiError, accountApi, uploadToSignedUrl, type AccountErrorKind } from '@/lib/account-api';
import { track } from '@/lib/analytics';
import { normalizeReview } from '@/lib/normalize';
import {
  ACCEPTED_PHOTO_TYPES,
  buildReviewBody,
  CATEGORY_KEYS,
  MAX_COMMENT_LENGTH,
  MAX_REVIEW_PHOTOS,
  MIN_COMMENT_LENGTH,
  selectPhotos,
  todayIso,
  validateReview,
  type PhotoError,
  type ReviewErrors,
  type ReviewFormValues,
} from '@/lib/review-form';
import { describedBy, FieldError, focusFirstInvalid, Notice } from '../form-bits';
import { StarRatingInput } from './star-rating-input';

type Photo = { kind: 'existing'; url: string } | { kind: 'new'; file: File; preview: string };

export type ReviewFormResult = { review: Review; mode: 'created' | 'updated' };

interface ReviewFormProps {
  locale: Locale;
  venueId: string;
  /** Editing the user's own review. */
  existing?: Review | null;
  onSubmitted: (result: ReviewFormResult) => void;
  /** 409: the user already reviewed this venue. */
  onConflict: () => void;
  onCancel: () => void;
}

function initialValues(existing?: Review | null): ReviewFormValues {
  return {
    overallRating: existing?.overallRating ?? 0,
    categories: {
      cleanliness: existing?.cleanlinessRating ?? 0,
      fun: existing?.funRating ?? 0,
      safety: existing?.safetyRating ?? 0,
    },
    comment: existing?.comment ?? '',
    visitDate: existing?.visitDate?.slice(0, 10) ?? '',
  };
}

type Status = { kind: 'idle' } | { kind: 'uploading'; done: number; total: number } | { kind: 'sending' } | { kind: 'error'; reason: AccountErrorKind | 'upload' };

export function ReviewForm({ locale, venueId, existing, onSubmitted, onConflict, onCancel }: ReviewFormProps) {
  const t = getDictionary(locale);
  const f = t.reviewForm;
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<ReviewFormValues>(() => initialValues(existing));
  const [errors, setErrors] = useState<ReviewErrors>({});
  const [photos, setPhotos] = useState<Photo[]>(() => (existing?.photos ?? []).map((url) => ({ kind: 'existing', url })));
  const [photoError, setPhotoError] = useState<PhotoError | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const today = todayIso();

  // Release object URLs of local previews when the form goes away.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(
    () => () => photosRef.current.forEach((p) => p.kind === 'new' && URL.revokeObjectURL(p.preview)),
    [],
  );

  const set = <K extends keyof ReviewFormValues>(key: K, value: ReviewFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const onPickPhotos = (list: FileList | null) => {
    if (!list) return;
    const { accepted, error } = selectPhotos(Array.from(list), photos.length);
    setPhotoError(error);
    if (accepted.length) {
      setPhotos((prev) => [...prev, ...accepted.map((file) => ({ kind: 'new' as const, file, preview: URL.createObjectURL(file) }))]);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => {
      const photo = prev[index];
      if (photo?.kind === 'new') URL.revokeObjectURL(photo.preview);
      return prev.filter((_, i) => i !== index);
    });
    setPhotoError(null);
  };

  const fail = (reason: AccountErrorKind | 'upload') => {
    setStatus({ kind: 'error', reason });
    requestAnimationFrame(() => alertRef.current?.focus());
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status.kind === 'uploading' || status.kind === 'sending') return;
    const nextErrors = validateReview(values, today);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }

    // 1. Upload new photos to signed Storage URLs, keeping already-saved ones.
    const fresh = photos.filter((p): p is Extract<Photo, { kind: 'new' }> => p.kind === 'new');
    const urls: string[] = [];
    let uploaded = 0;
    if (fresh.length) setStatus({ kind: 'uploading', done: 0, total: fresh.length });
    for (const photo of photos) {
      if (photo.kind === 'existing') {
        urls.push(photo.url);
        continue;
      }
      try {
        const { signedUrl, publicUrl } = await accountApi.photoUploadUrl(venueId, photo.file.type);
        await uploadToSignedUrl(signedUrl, photo.file);
        urls.push(publicUrl);
        uploaded += 1;
        setStatus({ kind: 'uploading', done: uploaded, total: fresh.length });
      } catch (error) {
        const kind = error instanceof AccountApiError ? error.kind : 'upload';
        return fail(kind === 'unauthenticated' || kind === 'rateLimited' || kind === 'profileIncomplete' ? kind : 'upload');
      }
    }

    // 2. Create or update the review.
    setStatus({ kind: 'sending' });
    const body = buildReviewBody(values, urls);
    try {
      const raw = existing
        ? await accountApi.updateReview(existing.id, body)
        : await accountApi.createReview(venueId, body);
      const review = normalizeReview({ ...existing, ...body, ...(raw ?? {}) });
      setStatus({ kind: 'idle' });
      track('review_submitted', { status: review.status === 'published' ? 'published' : 'pending', photoCount: urls.length });
      onSubmitted({ review, mode: existing ? 'updated' : 'created' });
    } catch (error) {
      const kind = error instanceof AccountApiError ? error.kind : 'server';
      if (kind === 'conflict' && !existing) return onConflict();
      fail(kind);
    }
  };

  const busy = status.kind === 'uploading' || status.kind === 'sending';
  const commentLength = values.comment.trim().length;
  const fid = (name: string) => `${id}-${name}`;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      className="card mt-4 space-y-6 p-5 sm:p-6"
      aria-labelledby={fid('title')}
      aria-busy={busy}
    >
      <h3 id={fid('title')} className="text-lg font-semibold">
        {existing ? f.editTitle : f.title}
      </h3>

      {status.kind === 'error' && (
        <Notice tone="error" focusRef={alertRef}>
          {f.errors[status.reason]}
        </Notice>
      )}

      <div>
        <StarRatingInput
          name={fid('overall')}
          legend={f.overall}
          value={values.overallRating}
          onChange={(v) => set('overallRating', v)}
          locale={locale}
          required
          size="lg"
          invalid={Boolean(errors.overallRating)}
          errorId={errors.overallRating ? fid('overall-error') : undefined}
        />
        {errors.overallRating && <FieldError id={fid('overall-error')}>{f.errors[errors.overallRating]}</FieldError>}
      </div>

      <div>
        <p className="field-label">{f.categoriesTitle}</p>
        <div className="space-y-3">
          {CATEGORY_KEYS.map((key) => (
            <StarRatingInput
              key={key}
              name={fid(key)}
              legend={t.venue.categories[key]}
              value={values.categories[key]}
              onChange={(v) => set('categories', { ...values.categories, [key]: v })}
              locale={locale}
              clearable
            />
          ))}
        </div>
      </div>

      <div>
        <label htmlFor={fid('comment')} className="field-label">
          {f.comment}
        </label>
        <textarea
          id={fid('comment')}
          name="comment"
          rows={5}
          required
          minLength={MIN_COMMENT_LENGTH}
          maxLength={MAX_COMMENT_LENGTH}
          className="input min-h-32 resize-y py-2.5"
          value={values.comment}
          onChange={(e) => set('comment', e.target.value)}
          aria-invalid={errors.comment ? true : undefined}
          aria-describedby={describedBy(errors.comment && fid('comment-error'), fid('comment-hint'), fid('comment-count'))}
        />
        <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-ink-muted">
          <p id={fid('comment-hint')}>{f.commentHint}</p>
          <p
            id={fid('comment-count')}
            className={`tabular-nums ${commentLength > 0 && commentLength < MIN_COMMENT_LENGTH ? 'font-medium text-accent-strong' : ''}`}
          >
            {f.commentCount(commentLength, MIN_COMMENT_LENGTH, MAX_COMMENT_LENGTH)}
          </p>
        </div>
        {errors.comment && <FieldError id={fid('comment-error')}>{f.errors[errors.comment]}</FieldError>}
      </div>

      <div>
        <label htmlFor={fid('date')} className="field-label">
          {f.visitDate}
        </label>
        <input
          id={fid('date')}
          name="visitDate"
          type="date"
          max={today}
          className="input sm:max-w-[14rem]"
          value={values.visitDate}
          onChange={(e) => set('visitDate', e.target.value)}
          aria-invalid={errors.visitDate ? true : undefined}
          aria-describedby={describedBy(errors.visitDate && fid('date-error'))}
        />
        {errors.visitDate && <FieldError id={fid('date-error')}>{f.errors[errors.visitDate]}</FieldError>}
      </div>

      <div>
        <p className="field-label" id={fid('photos-label')}>
          {f.photos}
        </p>
        <p id={fid('photos-hint')} className="text-sm text-ink-muted">
          {f.photosHint}
        </p>
        {photos.length > 0 && (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-labelledby={fid('photos-label')}>
            {photos.map((photo, index) => (
              <li key={photo.kind === 'new' ? photo.preview : photo.url} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-surface-muted">
                {photo.kind === 'new' ? (
                  // blob: object URL of a local file; the Next image optimizer cannot fetch it.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo.preview} alt={f.photoPreviewAlt(index + 1)} className="h-full w-full object-cover" />
                ) : (
                  <Image
                    src={photo.url}
                    alt={f.photoPreviewAlt(index + 1)}
                    fill
                    sizes="(min-width: 640px) 10rem, 45vw"
                    className="object-cover"
                  />
                )}
                <button
                  type="button"
                  className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full"
                  onClick={() => removePhoto(index)}
                  aria-label={f.removePhoto(index + 1)}
                  disabled={busy}
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-surface/90 text-ink shadow" aria-hidden="true">
                    <X className="h-4 w-4" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.some((p) => p.kind === 'new') && (
          <p className="mt-3 flex items-start gap-1.5 text-sm font-medium text-ink">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            {f.photosReviewNote}
          </p>
        )}
        {photos.length < MAX_REVIEW_PHOTOS && (
          <div className="mt-3">
            <input
              ref={fileRef}
              id={fid('photos')}
              type="file"
              accept={ACCEPTED_PHOTO_TYPES.join(',')}
              multiple
              className="peer sr-only"
              onChange={(e) => onPickPhotos(e.target.files)}
              aria-describedby={describedBy(photoError && fid('photos-error'), fid('photos-hint'))}
              disabled={busy}
            />
            <label
              htmlFor={fid('photos')}
              className="btn btn-secondary cursor-pointer peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus peer-focus-visible:outline-solid"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {f.addPhotos}
            </label>
          </div>
        )}
        {photoError && <FieldError id={fid('photos-error')}>{f.errors[photoError]}</FieldError>}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
          {f.cancel}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {status.kind === 'uploading'
            ? f.uploading(Math.min(status.done + 1, status.total), status.total)
            : status.kind === 'sending'
              ? f.submitting
              : existing
                ? f.update
                : f.submit}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {status.kind === 'uploading' ? f.uploading(Math.min(status.done + 1, status.total), status.total) : ''}
      </p>
    </form>
  );
}
