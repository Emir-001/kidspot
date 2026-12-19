'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Download, LogOut, MessageSquareText, Trash2 } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { AccountApiError, accountApi, type AccountErrorKind, type Me, type MyReview } from '@/lib/account-api';
import { signOutQuietly } from '@/lib/auth/complete';
import { withNext } from '@/lib/auth/next-path';
import { clearPendingSignUp } from '@/lib/auth/signup';
import { formatDate, formatRating } from '@/lib/format';
import { Stars } from '../rating';
import { ConfirmDialog } from '../confirm-dialog';
import { Notice } from '../form-bits';
import { AuthComingSoon } from '../auth/auth-states';
import { OnboardingForm } from '../auth/onboarding-form';
import { useAuth } from '../auth/use-auth';
import { ChangePasswordSection } from './change-password';
import { MyVenuesSection, VenueResultNotice } from './my-venues';

type Load<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; reason: AccountErrorKind };

function kindOf(error: unknown): AccountErrorKind {
  return error instanceof AccountApiError ? error.kind : 'server';
}

function reviewVenue(review: MyReview): { name: string | null; slug: string | null } {
  return {
    name: review.venueName ?? review.venue?.name ?? null,
    slug: review.venueSlug ?? review.venue?.slug ?? null,
  };
}

/** Set by the password-reset page (`/hesap?password=updated`). */
function PasswordUpdatedNotice({ message }: { message: string }) {
  const updated = useSearchParams().get('password') === 'updated';
  return updated ? <Notice tone="success">{message}</Notice> : null;
}

export function AccountView({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const a = t.account;
  const r = routes(locale);
  const router = useRouter();
  const auth = useAuth();
  const ids = useId();

  const [me, setMe] = useState<Load<Me> | { kind: 'onboarding' }>({ kind: 'loading' });
  const [reviews, setReviews] = useState<Load<MyReview[]>>({ kind: 'loading' });
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done' | AccountErrorKind>('idle');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteAck, setDeleteAck] = useState(false);
  const [deleteState, setDeleteState] = useState<'idle' | 'busy' | 'done' | AccountErrorKind>('idle');
  const [reviewToDelete, setReviewToDelete] = useState<MyReview | null>(null);
  const [reviewDeleteState, setReviewDeleteState] = useState<'idle' | 'busy' | AccountErrorKind>('idle');
  const deletedRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setMe({ kind: 'loading' });
    try {
      const profile = await accountApi.me();
      if (profile.onboarded === false) return setMe({ kind: 'onboarding' });
      setMe({ kind: 'ready', data: profile });
    } catch (error) {
      const reason = kindOf(error);
      if (reason === 'profileIncomplete' || reason === 'notFound') return setMe({ kind: 'onboarding' });
      return setMe({ kind: 'error', reason });
    }
    setReviews({ kind: 'loading' });
    try {
      setReviews({ kind: 'ready', data: await accountApi.myReviews() });
    } catch (error) {
      setReviews({ kind: 'error', reason: kindOf(error) });
    }
  }, []);

  useEffect(() => {
    // Data fetch once signed in; state updates happen after the awaited requests.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (auth.status === 'signedIn') void load();
  }, [auth.status, load]);

  const deleted = deleteState === 'done';
  useEffect(() => {
    if (auth.status === 'signedOut' && !deleted) router.replace(withNext(r.signIn, r.account));
  }, [auth.status, deleted, router, r.signIn, r.account]);

  const signOut = async () => {
    await signOutQuietly();
    router.replace(r.home);
    router.refresh();
  };

  const onExport = async () => {
    setExportState('busy');
    try {
      const data = await accountApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kidspot-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportState('done');
    } catch (error) {
      setExportState(kindOf(error));
    }
  };

  const onDeleteAccount = async () => {
    setDeleteState('busy');
    try {
      await accountApi.deleteAccount();
    } catch (error) {
      return setDeleteState(kindOf(error));
    }
    clearPendingSignUp();
    setDeleteState('done');
    setDeleteOpen(false);
    // The API deleted the auth user; only the local session is left to clear.
    await signOutQuietly('local');
    requestAnimationFrame(() => deletedRef.current?.focus());
  };

  const onDeleteReview = async () => {
    if (!reviewToDelete) return;
    setReviewDeleteState('busy');
    try {
      await accountApi.deleteReview(reviewToDelete.id);
    } catch (error) {
      return setReviewDeleteState(kindOf(error));
    }
    setReviews((prev) =>
      prev.kind === 'ready' ? { kind: 'ready', data: prev.data.filter((x) => x.id !== reviewToDelete.id) } : prev,
    );
    setReviewToDelete(null);
    setReviewDeleteState('idle');
  };

  if (deleteState === 'done') {
    return (
      <div ref={deletedRef} tabIndex={-1} role="status" className="card p-6 focus:outline-none sm:p-8">
        <h2 className="text-xl font-semibold">{a.deletedTitle}</h2>
        <p className="mt-2 text-ink-muted">{a.deletedBody}</p>
        <Link href={r.home} className="btn btn-primary mt-6">
          {t.errors.backHome}
        </Link>
      </div>
    );
  }
  if (auth.status === 'unavailable') return <AuthComingSoon locale={locale} />;
  if (me.kind === 'onboarding') return <OnboardingForm locale={locale} onDone={() => void load()} />;
  if (auth.status !== 'signedIn' || me.kind === 'loading') {
    return (
      <div role="status" aria-label={a.loading} className="space-y-4">
        <div className="skeleton h-32" />
        <div className="skeleton h-48" />
      </div>
    );
  }
  if (me.kind === 'error') {
    return (
      <Notice tone="error" title={a.loadError}>
        <p>{t.reviewForm.errors[me.reason]}</p>
        <button type="button" className="btn btn-secondary mt-3" onClick={() => void load()}>
          {t.common.retry}
        </button>
      </Notice>
    );
  }

  const profile = me.data;
  const errorText = (reason: AccountErrorKind) => t.reviewForm.errors[reason];

  return (
    <div className="space-y-8">
      <Suspense fallback={null}>
        <PasswordUpdatedNotice message={a.passwordChanged} />
        <VenueResultNotice locale={locale} />
      </Suspense>
      {/* Profile ---------------------------------------------------------- */}
      <section aria-labelledby={`${ids}-profile`} className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id={`${ids}-profile`} className="text-lg font-semibold">
            {a.profile}
          </h2>
          <button type="button" className="btn btn-secondary" onClick={signOut}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {a.signOut}
          </button>
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            <dt className="text-sm text-ink-muted">{a.displayName}</dt>
            <dd className="mt-0.5 font-medium">{profile.displayName || a.noDisplayName}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-ink-muted">{a.email}</dt>
            <dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink-muted">{a.memberSince}</dt>
            <dd className="mt-0.5 font-medium">{formatDate(profile.createdAt, locale)}</dd>
          </div>
        </dl>
      </section>

      <MyVenuesSection locale={locale} />

      <ChangePasswordSection locale={locale} />

      {/* My reviews ------------------------------------------------------- */}
      <section aria-labelledby={`${ids}-reviews`}>
        <h2 id={`${ids}-reviews`} className="text-lg font-semibold">
          {a.myReviews}
        </h2>
        {reviews.kind === 'loading' && <div className="skeleton mt-4 h-24" role="status" aria-label={t.common.loading} />}
        {reviews.kind === 'error' && (
          <Notice tone="error" className="mt-4">
            {a.myReviewsError}
          </Notice>
        )}
        {reviews.kind === 'ready' && reviews.data.length === 0 && (
          <div className="card mt-4 flex items-start gap-3 p-5">
            <MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
            <p className="text-sm text-ink-muted">{a.myReviewsEmpty}</p>
          </div>
        )}
        {reviews.kind === 'ready' && reviews.data.length > 0 && (
          <ul className="mt-4 space-y-3">
            {reviews.data.map((review) => {
              const venue = reviewVenue(review);
              const status = review.status ?? 'published';
              return (
                <li key={review.id} className="card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {venue.slug ? (
                        <Link href={r.venue(venue.slug)} className="link">
                          {venue.name ?? a.viewVenue}
                        </Link>
                      ) : (
                        (venue.name ?? a.unknownVenue)
                      )}
                    </p>
                    <span
                      className={`chip ${status === 'published' ? 'bg-success-soft' : status === 'pending' ? 'bg-accent-soft text-accent-strong' : 'bg-danger-soft text-danger'}`}
                    >
                      {a.reviewStatus[status]}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
                    <Stars value={review.overallRating} />
                    <span className="sr-only">{t.venue.ratingOutOf(formatRating(review.overallRating, locale))}</span>
                    <time dateTime={review.createdAt}>{formatDate(review.createdAt, locale)}</time>
                  </div>
                  {review.comment && <p className="mt-2 line-clamp-3 text-sm">{review.comment}</p>}
                  {review.photoItems && review.photoItems.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-2" aria-label={t.reviewForm.photos}>
                      {review.photoItems.map((photo, index) => (
                        <li key={photo.id}>
                          <span
                            className={`chip text-xs ${photo.status === 'approved' ? 'bg-success-soft' : photo.status === 'pending' ? 'bg-accent-soft text-accent-strong' : 'bg-danger-soft text-danger'}`}
                          >
                            {t.reviewForm.photoStatusLabel(index + 1, t.reviewForm.photoStatus[photo.status])}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    review.photos?.length > 0 && <p className="mt-2 text-sm text-ink-muted">{a.photosReviewNote}</p>
                  )}
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      className="btn btn-ghost text-danger"
                      onClick={() => {
                        setReviewDeleteState('idle');
                        setReviewToDelete(review);
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t.reviewForm.delete}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Data & deletion -------------------------------------------------- */}
      <section aria-labelledby={`${ids}-data`} className="space-y-4">
        <h2 id={`${ids}-data`} className="text-lg font-semibold">
          {a.data}
        </h2>
        <div className="card p-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
          <div>
            <h3 className="font-semibold">{a.exportTitle}</h3>
            <p className="mt-1 text-sm text-ink-muted">{a.exportBody}</p>
            <p aria-live="polite" className="mt-1 text-sm">
              {exportState === 'done' ? a.exportDone : exportState !== 'idle' && exportState !== 'busy' ? errorText(exportState) : ''}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary mt-3 w-full shrink-0 sm:mt-0 sm:w-auto"
            onClick={onExport}
            disabled={exportState === 'busy'}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exportState === 'busy' ? a.exporting : a.exportButton}
          </button>
        </div>
        <div className="card border-danger/40 p-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
          <div>
            <h3 className="font-semibold text-danger">{a.deleteTitle}</h3>
            <p className="mt-1 text-sm text-ink-muted">{a.deleteBody}</p>
          </div>
          <button
            type="button"
            className="btn btn-danger mt-3 w-full shrink-0 sm:mt-0 sm:w-auto"
            onClick={() => {
              setDeleteAck(false);
              setDeleteState('idle');
              setDeleteOpen(true);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {a.deleteButton}
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title={a.deleteDialogTitle}
        confirmLabel={a.deleteConfirm}
        busyLabel={a.deleting}
        cancelLabel={a.cancel}
        busy={deleteState === 'busy'}
        confirmDisabled={!deleteAck}
        danger
        onConfirm={onDeleteAccount}
        onCancel={() => setDeleteOpen(false)}
      >
        <p>{a.deleteDialogBody}</p>
        <div className="flex items-start gap-3">
          <input
            id={`${ids}-ack`}
            type="checkbox"
            className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-[var(--danger)]"
            checked={deleteAck}
            onChange={(e) => setDeleteAck(e.target.checked)}
          />
          <label htmlFor={`${ids}-ack`} className="cursor-pointer font-medium">
            {a.deleteConfirmLabel}
          </label>
        </div>
        {deleteState !== 'idle' && deleteState !== 'busy' && <Notice tone="error">{errorText(deleteState)}</Notice>}
      </ConfirmDialog>

      <ConfirmDialog
        open={reviewToDelete !== null}
        title={t.reviewForm.deleteConfirmTitle}
        confirmLabel={t.reviewForm.deleteConfirm}
        busyLabel={t.reviewForm.deleting}
        cancelLabel={t.reviewForm.cancel}
        busy={reviewDeleteState === 'busy'}
        danger
        onConfirm={onDeleteReview}
        onCancel={() => setReviewToDelete(null)}
      >
        <p>{t.reviewForm.deleteConfirmBody}</p>
        {reviewDeleteState !== 'idle' && reviewDeleteState !== 'busy' && (
          <Notice tone="error">{errorText(reviewDeleteState)}</Notice>
        )}
      </ConfirmDialog>
    </div>
  );
}
