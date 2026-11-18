'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Flag, ImageOff, MessageSquareText, PencilLine, Sparkles, ThumbsUp, Trash2 } from 'lucide-react';
import type { Paginated } from '@kidspot/shared-types';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { AccountApiError, accountApi, REPORT_REASONS, type AccountErrorKind, type ReportReason } from '@/lib/account-api';
import { withNext } from '@/lib/auth/next-path';
import { getAccessToken } from '@/lib/supabase/client';
import { formatDate, formatRating } from '@/lib/format';
import { normalizeReview } from '@/lib/normalize';
import type { DataSource, WebReview } from '@/lib/types';
import { ConfirmDialog } from '../confirm-dialog';
import { Notice } from '../form-bits';
import { Stars } from '../rating';
import { useAuth } from '../auth/use-auth';
import { ReviewForm, type ReviewFormResult } from './review-form';

interface VenueReviewsProps {
  locale: Locale;
  venueId: string;
  source: DataSource;
  /** `null` = the list could not be loaded. */
  initial: Paginated<WebReview> | null;
  /** Section heading, rendered next to the "Write a review" button. */
  children: ReactNode;
  /** Venue text is Turkish; marks it on other-language pages. */
  contentLang?: string;
}

type Banner =
  | { kind: 'published' | 'pending' | 'updated' | 'deleted'; withPhotos?: boolean }
  | { kind: 'already' }
  | { kind: 'error'; reason: AccountErrorKind };

function errorKind(error: unknown): AccountErrorKind {
  return error instanceof AccountApiError ? error.kind : 'server';
}

export function VenueReviews({ locale, venueId, source, initial, children, contentLang }: VenueReviewsProps) {
  const t = getDictionary(locale);
  const f = t.reviewForm;
  const r = routes(locale);
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const panelId = useId();
  const bannerRef = useRef<HTMLDivElement>(null);

  const [items, setItems] = useState<WebReview[]>(initial?.items ?? []);
  const [mine, setMine] = useState<WebReview | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notePanel, setNotePanel] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toDelete, setToDelete] = useState(false);
  const [deleteState, setDeleteState] = useState<'idle' | 'busy' | AccountErrorKind>('idle');

  const signedIn = auth.status === 'signedIn';
  const userId = signedIn ? auth.user.id : null;
  const canReview = source === 'api';

  // The signed-in user's own review of this venue (may be pending, so not in the public list).
  useEffect(() => {
    if (!signedIn || !canReview) return;
    let active = true;
    accountApi
      .myReviews()
      .then((list) => {
        const own = list.find((x) => x.venueId === venueId);
        if (active && own) setMine(normalizeReview(own));
      })
      .catch(() => {
        // Not fatal: the list match by userId and a 409 on submit still cover it.
      });
    return () => {
      active = false;
    };
  }, [signedIn, canReview, venueId]);

  const own = mine ?? items.find((x) => userId && x.userId === userId) ?? null;
  const others = items.filter((x) => x.id !== own?.id);

  const announce = (next: Banner) => {
    setBanner(next);
    requestAnimationFrame(() => bannerRef.current?.focus());
  };

  /** True when signed in; otherwise sends the visitor to sign-in (returning here). */
  const ensureSignedIn = async (): Promise<boolean> => {
    // A click can land before the session check finishes: ask Supabase directly.
    if (auth.status === 'signedIn' || (auth.status === 'loading' && (await getAccessToken()))) return true;
    router.push(withNext(r.signIn, pathname));
    return false;
  };

  const onWrite = async () => {
    setBanner(null);
    if (auth.status === 'unavailable' || !canReview) return setNotePanel((v) => !v);
    if (await ensureSignedIn()) setFormOpen(true);
  };

  const onSubmitted = ({ review, mode }: ReviewFormResult) => {
    setFormOpen(false);
    setMine(review);
    if (review.status === 'published') {
      setItems((prev) => [review, ...prev.filter((x) => x.id !== review.id)]);
    } else {
      setItems((prev) => prev.filter((x) => x.id !== review.id));
    }
    announce({
      kind: mode === 'updated' && review.status === 'published' ? 'updated' : review.status === 'published' ? 'published' : 'pending',
      withPhotos: review.photos.length > 0,
    });
  };

  const onDelete = async () => {
    if (!own) return;
    setDeleteState('busy');
    try {
      await accountApi.deleteReview(own.id);
    } catch (error) {
      const kind = errorKind(error);
      if (kind !== 'notFound') return setDeleteState(kind);
    }
    setItems((prev) => prev.filter((x) => x.id !== own.id));
    setMine(null);
    setToDelete(false);
    setDeleteState('idle');
    announce({ kind: 'deleted' });
  };

  const bannerView = banner && (
    <div className="mt-4">
      {banner.kind === 'error' ? (
        <Notice tone="error" focusRef={bannerRef}>
          {f.errors[banner.reason]}
        </Notice>
      ) : banner.kind === 'already' ? (
        <Notice tone="info" focusRef={bannerRef} title={f.alreadyTitle}>
          <p>{f.alreadyBody}</p>
          {own && (
            <button type="button" className="btn btn-secondary mt-3" onClick={() => (setBanner(null), setFormOpen(true))}>
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              {f.editMine}
            </button>
          )}
        </Notice>
      ) : (
        <Notice
          tone={banner.kind === 'pending' ? 'info' : 'success'}
          focusRef={bannerRef}
          title={
            banner.kind === 'published'
              ? f.publishedTitle
              : banner.kind === 'pending'
                ? f.pendingTitle
                : banner.kind === 'updated'
                  ? f.updatedTitle
                  : f.deleted
          }
        >
          {banner.kind === 'published' && <p>{f.publishedBody}</p>}
          {(banner.kind === 'published' || banner.kind === 'updated') && banner.withPhotos && (
            <p className={banner.kind === 'published' ? 'mt-1' : undefined}>{f.publishedPhotosNote}</p>
          )}
          {banner.kind === 'pending' && (
            <p>
              {f.pendingBody}{' '}
              <Link href={r.account} className="link font-medium">
                {t.account.title}
              </Link>
            </p>
          )}
        </Notice>
      )}
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {children}
        {!formOpen && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onWrite}
            aria-expanded={auth.status === 'unavailable' || !canReview ? notePanel : undefined}
            aria-controls={auth.status === 'unavailable' || !canReview ? panelId : undefined}
          >
            <PencilLine className="h-4 w-4" aria-hidden="true" />
            {own ? f.editMine : t.venue.writeReview}
          </button>
        )}
      </div>

      {/* Accounts not configured, or a sample venue: explain instead of a form. */}
      <div
        id={panelId}
        hidden={!notePanel}
        className="mt-4 rounded-2xl border border-primary/30 bg-primary-soft p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 [&[hidden]]:hidden"
      >
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            {canReview ? t.venue.writeReviewSoonTitle : f.sampleVenue}
          </p>
          {canReview && <p className="mt-1 text-sm">{t.venue.writeReviewSoonBody}</p>}
        </div>
        {canReview && (
          <Link href={r.earlyAccessSection} className="btn btn-primary mt-3 w-full shrink-0 sm:mt-0 sm:w-auto">
            {t.venue.writeReviewCta}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {formOpen && (
        <ReviewForm
          key={own?.id ?? 'new'}
          locale={locale}
          venueId={venueId}
          existing={own}
          onSubmitted={onSubmitted}
          onConflict={() => {
            setFormOpen(false);
            announce({ kind: 'already' });
          }}
          onCancel={() => setFormOpen(false)}
        />
      )}

      {bannerView}

      {own && !formOpen && (
        <div className="mt-4">
          <ReviewCard
            review={own}
            locale={locale}
            contentLang={contentLang}
            label={f.yourReview}
            highlight
            actions={
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => (setBanner(null), setFormOpen(true))}>
                  <PencilLine className="h-4 w-4" aria-hidden="true" />
                  {f.edit}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost text-danger"
                  onClick={() => {
                    setDeleteState('idle');
                    setToDelete(true);
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {f.delete}
                </button>
              </div>
            }
          />
        </div>
      )}

      {initial === null ? (
        <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
          {t.venue.reviewsError}
        </p>
      ) : others.length === 0 && !own ? (
        <div className="card mt-4 flex items-start gap-3 p-5">
          <MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <p className="text-sm text-ink-muted">
            {auth.status === 'unavailable' || !canReview ? t.venue.reviewsEmpty : t.venue.reviewsEmptyOpen}
          </p>
        </div>
      ) : (
        others.length > 0 && (
          <ul className="mt-4 space-y-4">
            {others.map((review) => (
              <li key={review.id}>
                <ReviewCard
                  review={review}
                  locale={locale}
                  contentLang={contentLang}
                  ensureSignedIn={canReview && auth.status !== 'unavailable' ? ensureSignedIn : undefined}
                  actions={
                    canReview && auth.status !== 'unavailable' ? (
                      <ReviewActions
                        review={review}
                        locale={locale}
                        ensureSignedIn={ensureSignedIn}
                      />
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
        )
      )}

      <ConfirmDialog
        open={toDelete}
        title={f.deleteConfirmTitle}
        confirmLabel={f.deleteConfirm}
        busyLabel={f.deleting}
        cancelLabel={f.cancel}
        busy={deleteState === 'busy'}
        danger
        onConfirm={onDelete}
        onCancel={() => setToDelete(false)}
      >
        <p>{f.deleteConfirmBody}</p>
        {deleteState !== 'idle' && deleteState !== 'busy' && <Notice tone="error">{f.errors[deleteState]}</Notice>}
      </ConfirmDialog>
    </div>
  );
}

function ReviewCard({
  review,
  locale,
  contentLang,
  actions,
  label,
  highlight = false,
  ensureSignedIn,
}: {
  review: WebReview;
  locale: Locale;
  contentLang?: string;
  /** Enables "Report" on this review's photos (a review by someone else, signed-in flow). */
  ensureSignedIn?: () => Promise<boolean>;
  actions?: ReactNode;
  label?: string;
  highlight?: boolean;
}) {
  const t = getDictionary(locale);
  const author = review.authorName ?? t.venue.anonymousParent;
  return (
    <article className={`card p-5 ${highlight ? 'border-primary/40' : ''}`} aria-label={label ?? author}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {label ? <span className="text-primary">{label}</span> : author}
          {review.status === 'pending' && <span className="chip bg-accent-soft text-accent-strong">{t.reviewForm.pendingBadge}</span>}
        </p>
        <time dateTime={review.createdAt} className="text-sm text-ink-muted">
          {formatDate(review.createdAt, locale)}
        </time>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Stars value={review.overallRating} />
        <span className="sr-only">{t.venue.ratingOutOf(formatRating(review.overallRating, locale))}</span>
      </div>
      {review.comment && (
        <p className="mt-3 whitespace-pre-line" lang={contentLang}>
          {review.comment}
        </p>
      )}
      <ReviewPhotos review={review} locale={locale} showStatus={highlight} ensureSignedIn={ensureSignedIn} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
          {review.visitDate && <span>{t.venue.visitDate(formatDate(review.visitDate, locale))}</span>}
          {review.helpfulCount > 0 && <span>{t.venue.helpful(review.helpfulCount)}</span>}
        </p>
        {actions}
      </div>
    </article>
  );
}

/** "Helpful" (once per user) and "Report" (with a reason) on someone else's review. */
function ReviewActions({
  review,
  locale,
  ensureSignedIn,
}: {
  review: WebReview;
  locale: Locale;
  ensureSignedIn: () => Promise<boolean>;
}) {
  const f = getDictionary(locale).reviewForm;
  const id = useId();
  const [helped, setHelped] = useState(false);
  const [helpBusy, setHelpBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [message, setMessage] = useState<string>('');

  const onHelpful = async () => {
    if (helped || helpBusy || !(await ensureSignedIn())) return;
    setHelpBusy(true);
    setHelped(true);
    try {
      await accountApi.markHelpful(review.id);
      setMessage('');
    } catch (error) {
      const kind = errorKind(error);
      if (kind !== 'conflict') {
        setHelped(false);
        setMessage(f.errors[kind]);
      }
    } finally {
      setHelpBusy(false);
    }
  };

  return (
    <div className="w-full sm:w-auto">
      <div className="flex flex-wrap justify-end gap-1">
        <button
          type="button"
          className="btn btn-ghost px-3"
          aria-pressed={helped}
          onClick={onHelpful}
          disabled={helpBusy}
        >
          <ThumbsUp className={`h-4 w-4 ${helped ? 'fill-current' : ''}`} aria-hidden="true" />
          {helped ? f.helpfulDone : f.helpful}
        </button>
        {!reportSent && (
          <button
            type="button"
            className="btn btn-ghost px-3 text-ink-muted"
            aria-expanded={reportOpen}
            aria-controls={`${id}-report`}
            onClick={async () => {
              if (reportOpen || (await ensureSignedIn())) setReportOpen((v) => !v);
            }}
          >
            <Flag className="h-4 w-4" aria-hidden="true" />
            {f.report}
          </button>
        )}
      </div>
      <p aria-live="polite" className="text-right text-sm text-danger empty:hidden">
        {message}
      </p>
      {reportSent ? (
        <p role="status" className="mt-2 text-right text-sm font-medium text-success">
          {f.reportSent}
        </p>
      ) : (
        <div id={`${id}-report`} hidden={!reportOpen} className="mt-3 [&[hidden]]:hidden">
          <ReportForm
            locale={locale}
            title={f.reportTitle}
            onSubmit={(reason) => accountApi.report(review.id, reason)}
            onSent={() => setReportSent(true)}
          />
        </div>
      )}
    </div>
  );
}

/** Reason picker + submit, shared by "report review" and "report photo". A 409 counts as sent. */
function ReportForm({
  locale,
  title,
  onSubmit,
  onSent,
}: {
  locale: Locale;
  title: string;
  onSubmit: (reason: ReportReason) => Promise<unknown>;
  onSent: () => void;
}) {
  const f = getDictionary(locale).reviewForm;
  const id = useId();
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [state, setState] = useState<'idle' | 'busy' | 'reasonRequired' | AccountErrorKind>('idle');

  const submit = async () => {
    if (!reason) return setState('reasonRequired');
    setState('busy');
    try {
      await onSubmit(reason);
      onSent();
    } catch (error) {
      const kind = errorKind(error);
      if (kind === 'conflict') onSent();
      else setState(kind);
    }
  };

  return (
    <div className="rounded-xl border border-line bg-surface-muted p-4 text-left">
      <fieldset>
        <legend className="text-sm font-semibold">{title}</legend>
        <div className="mt-2 space-y-1">
          {REPORT_REASONS.map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="radio"
                name={`${id}-reason`}
                value={value}
                className="h-5 w-5 shrink-0 accent-[var(--primary)]"
                checked={reason === value}
                onChange={() => {
                  setReason(value);
                  if (state === 'reasonRequired') setState('idle');
                }}
              />
              {f.reportReasons[value]}
            </label>
          ))}
        </div>
      </fieldset>
      {state !== 'idle' && state !== 'busy' && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {f.errors[state]}
        </p>
      )}
      <button type="button" className="btn btn-primary mt-3" onClick={submit} disabled={state === 'busy'}>
        {state === 'busy' ? f.submitting : f.reportSubmit}
      </button>
    </div>
  );
}

/**
 * Review photo thumbnails. Photos of other people's reviews get a "Report"
 * button (when the API sent photo ids); the author's own photos show their
 * moderation status.
 */
function ReviewPhotos({
  review,
  locale,
  showStatus,
  ensureSignedIn,
}: {
  review: WebReview;
  locale: Locale;
  showStatus: boolean;
  ensureSignedIn?: () => Promise<boolean>;
}) {
  const t = getDictionary(locale);
  const f = t.reviewForm;
  const [reporting, setReporting] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const photos = review.photoItems ?? review.photos.map((url) => ({ id: null, url, status: 'approved' as const }));
  if (photos.length === 0) return null;
  const reportable = ensureSignedIn !== undefined && !showStatus && !sent;

  return (
    <div className="mt-3">
      <ul className="flex flex-wrap gap-3">
        {photos.map((photo, index) => (
          <li key={photo.id ?? photo.url} className="flex w-20 flex-col items-stretch gap-1">
            <div className="relative h-20 w-20 overflow-hidden rounded-lg border border-line bg-surface-muted">
              {photo.status === 'rejected' ? (
                <span className="grid h-full w-full place-items-center text-ink-muted">
                  <ImageOff className="h-6 w-6" aria-hidden="true" />
                </span>
              ) : (
                <a href={photo.url} target="_blank" rel="noopener noreferrer" className="block h-full w-full">
                  <Image src={photo.url} alt={f.reviewPhotoAlt(index + 1)} fill sizes="5rem" className="object-cover" />
                  <span className="sr-only"> {t.common.externalLinkHint}</span>
                </a>
              )}
            </div>
            {showStatus && review.photoItems && (
              <span
                className={`chip justify-center px-1 text-xs ${photo.status === 'approved' ? 'bg-success-soft' : photo.status === 'pending' ? 'bg-accent-soft text-accent-strong' : 'bg-danger-soft text-danger'}`}
                aria-label={f.photoStatusLabel(index + 1, f.photoStatus[photo.status])}
              >
                {f.photoStatus[photo.status]}
              </span>
            )}
            {reportable && photo.id && (
              <button
                type="button"
                className="btn btn-ghost min-h-11 px-1 text-xs text-ink-muted"
                aria-expanded={reporting === photo.id}
                aria-label={f.reportPhotoLabel(index + 1)}
                onClick={async () => {
                  if (reporting === photo.id) return setReporting(null);
                  if (await ensureSignedIn()) setReporting(photo.id);
                }}
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                {f.report}
              </button>
            )}
          </li>
        ))}
      </ul>
      {reporting && !sent && (
        <div className="mt-3">
          <ReportForm
            key={reporting}
            locale={locale}
            title={f.reportPhotoTitle}
            onSubmit={(reason) => accountApi.reportPhoto(reporting, reason)}
            onSent={() => {
              setSent(true);
              setReporting(null);
            }}
          />
        </div>
      )}
      {sent && (
        <p role="status" className="mt-2 text-sm font-medium text-success">
          {f.reportSent}
        </p>
      )}
    </div>
  );
}
