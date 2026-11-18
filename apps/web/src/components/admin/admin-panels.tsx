'use client';

import Image from 'next/image';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Ban, Check, ExternalLink, Flag, ImageOff, ShieldAlert, X } from 'lucide-react';
import { getDictionary, localeTags, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import {
  adminApi,
  type AdminPhoto,
  type AdminReport,
  type AdminReview,
  type AdminSummary,
  type AdminVenue,
} from '@/lib/admin-api';
import { localizeTargetUrl, sortReports } from '@/lib/admin-state';
import { formatRating } from '@/lib/format';
import { Notice } from '../form-bits';
import { Stars } from '../rating';
import { DecisionDialog, PhotoViewer } from './admin-dialogs';
import { useAdminList, type AdminList } from './use-admin-list';

export interface Counters {
  adjust: (key: keyof AdminSummary, delta: number) => void;
  refresh: () => void;
}

export interface PanelProps {
  locale: Locale;
  status: string;
  page: number;
  onPage: (page: number) => void;
  counters: Counters;
}

function formatDateTime(iso: string, locale: Locale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(localeTags[locale], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(date);
}

type Feedback = { kind: 'ok' } | { kind: 'error'; text: string } | null;

/**
 * Shared decision flow: optimistic removal, counter updates (rolled back on
 * failure), feedback message and keyboard focus moving to the next row.
 */
function useDecisions<T extends { id: string }>(
  list: AdminList<T>,
  { locale, counterKey, counts, counters }: { locale: Locale; counterKey: keyof AdminSummary; counts: boolean; counters: Counters },
) {
  const t = getDictionary(locale).admin;
  const [feedback, setFeedback] = useState<Feedback>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const decide = async (id: string, commit: () => Promise<unknown>) => {
    setFeedback(null);
    const index = list.items.findIndex((x) => x.id === id);
    if (counts) counters.adjust(counterKey, -1);
    const error = await list.run(id, commit);
    if (error) {
      if (counts) counters.adjust(counterKey, 1);
      setFeedback({ kind: 'error', text: `${t.undone} ${t.errors[error.kind]}` });
      return;
    }
    setFeedback({ kind: 'ok' });
    counters.refresh();
    // The row is gone: keep keyboard users in the list instead of dropping focus to <body>.
    requestAnimationFrame(() => {
      const rows = containerRef.current?.querySelectorAll<HTMLElement>('[data-row]');
      const next = rows?.[index] ?? rows?.[index - 1];
      (next?.querySelector<HTMLElement>('button, a[href]') ?? containerRef.current)?.focus();
    });
  };

  const message = (
    <>
      {feedback?.kind === 'error' && <Notice tone="error" className="mb-4">{feedback.text}</Notice>}
      <p role="status" className="sr-only">
        {feedback?.kind === 'ok' ? t.done : ''}
      </p>
    </>
  );

  return { decide, containerRef, message };
}

function ListFrame<T extends { id: string }>({
  locale,
  list,
  page,
  onPage,
  containerRef,
  message,
  children,
}: {
  locale: Locale;
  list: AdminList<T>;
  page: number;
  onPage: (page: number) => void;
  containerRef: RefObject<HTMLDivElement | null>;
  message: ReactNode;
  children: ReactNode;
}) {
  const t = getDictionary(locale);
  const a = t.admin;
  if (list.loading) {
    return (
      <div role="status" aria-label={a.loading} className="space-y-3">
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
      </div>
    );
  }
  if (list.error) {
    return (
      <Notice tone="error" title={a.loadError}>
        <p>{a.errors[list.error.kind]}</p>
        <button type="button" className="btn btn-secondary mt-3" onClick={list.reload}>
          {t.common.retry}
        </button>
      </Notice>
    );
  }
  return (
    <div ref={containerRef} tabIndex={-1} className="focus:outline-none">
      {message}
      {list.items.length === 0 ? (
        <div className="card p-5 text-sm text-ink-muted">{a.empty}</div>
      ) : (
        children
      )}
      {(page > 1 || list.hasMore) && (
        <nav aria-label={a.pagination} className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-sm text-ink-muted">
            {a.pageInfo(page, list.total)}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
              {a.previous}
            </button>
            <button type="button" className="btn btn-secondary" disabled={!list.hasMore} onClick={() => onPage(page + 1)}>
              {a.next}
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

function ActionButton({
  icon,
  label,
  subject,
  locale,
  tone = 'secondary',
  onClick,
}: {
  icon: ReactNode;
  label: string;
  subject: string;
  locale: Locale;
  tone?: 'primary' | 'secondary' | 'danger';
  onClick: () => void;
}) {
  const a = getDictionary(locale).admin;
  return (
    <button
      type="button"
      className={`btn ${tone === 'primary' ? 'btn-primary' : tone === 'danger' ? 'btn-secondary text-danger' : 'btn-secondary'}`}
      aria-label={a.actionLabel(label, subject)}
      onClick={onClick}
    >
      {icon}
      {label}
    </button>
  );
}

const ICON = 'h-4 w-4';

// --- Reviews ---------------------------------------------------------------------

export function ReviewsPanel({ locale, status, page, onPage, counters }: PanelProps) {
  const t = getDictionary(locale);
  const a = t.admin;
  const r = routes(locale);
  const list = useAdminList<AdminReview>(adminApi.reviews, status, page, onPage);
  const { decide, containerRef, message } = useDecisions(list, { locale, counterKey: 'pendingReviews', counts: status === 'pending', counters });
  const [viewer, setViewer] = useState<{ url: string; alt: string } | null>(null);
  const [rejecting, setRejecting] = useState<{ review: AdminReview; open: boolean } | null>(null);

  return (
    <>
      <ListFrame locale={locale} list={list} page={page} onPage={onPage} containerRef={containerRef} message={message}>
        <ul className="space-y-4">
          {list.items.map((review) => {
            const author = review.authorName ?? t.venue.anonymousParent;
            return (
              <li key={review.id} data-row className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <a href={r.venue(review.venueSlug)} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1.5 font-semibold">
                    {review.venueName}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only"> {t.common.externalLinkHint}</span>
                  </a>
                  <div className="flex flex-wrap gap-2">
                    {review.moderationReason && (
                      <span className="chip bg-accent-soft text-accent-strong">{a.reasonBadge(a.reasons[review.moderationReason])}</span>
                    )}
                    {review.reportCount > 0 && <span className="chip bg-danger-soft text-danger">{a.reportCount(review.reportCount)}</span>}
                  </div>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                  <span>{a.reviewBy(author)}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Stars value={review.overallRating} />
                    <span className="sr-only">{t.venue.ratingOutOf(formatRating(review.overallRating, locale))}</span>
                  </span>
                  <time dateTime={review.createdAt}>{formatDateTime(review.createdAt, locale)}</time>
                </div>
                {review.comment ? (
                  <p className="mt-3 whitespace-pre-line [overflow-wrap:anywhere]" lang="tr">
                    {review.comment}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-ink-muted">{a.noComment}</p>
                )}
                {review.photos.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2" aria-label={a.photoCount(review.photos.length)}>
                    {review.photos.map((photo, index) => {
                      const alt = a.reviewPhotoAlt(review.venueName, index + 1);
                      return (
                        <li key={photo.id} className="relative h-16 w-16 overflow-hidden rounded-lg border border-line bg-surface-muted">
                          <button
                            type="button"
                            className="block h-full w-full"
                            aria-label={a.enlarge(`${review.venueName} ${index + 1}`)}
                            onClick={() => setViewer({ url: photo.url, alt })}
                          >
                            <Image src={photo.url} alt="" fill sizes="4rem" className="object-cover" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  {review.status !== 'rejected' && (
                    <ActionButton
                      locale={locale}
                      icon={<X className={ICON} aria-hidden="true" />}
                      label={a.reject}
                      subject={`${review.venueName}, ${author}`}
                      tone="danger"
                      onClick={() => setRejecting({ review, open: true })}
                    />
                  )}
                  {review.status !== 'published' && (
                    <ActionButton
                      locale={locale}
                      icon={<Check className={ICON} aria-hidden="true" />}
                      label={a.approve}
                      subject={`${review.venueName}, ${author}`}
                      tone="primary"
                      onClick={() => void decide(review.id, () => adminApi.decideReview(review.id, 'approve'))}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </ListFrame>
      <PhotoViewer locale={locale} photo={viewer} onClose={() => setViewer(null)} />
      {rejecting && (
        <DecisionDialog
          key={rejecting.review.id}
          locale={locale}
          open={rejecting.open}
          title={a.rejectReviewTitle}
          body={a.rejectReviewBody}
          confirmLabel={a.reject}
          withNote
          onCancel={() => setRejecting({ ...rejecting, open: false })}
          onConfirm={(note) => {
            setRejecting({ ...rejecting, open: false });
            void decide(rejecting.review.id, () => adminApi.decideReview(rejecting.review.id, 'reject', note));
          }}
        />
      )}
    </>
  );
}

// --- Photos ------------------------------------------------------------------------

export function PhotosPanel({ locale, status, page, onPage, counters }: PanelProps) {
  const a = getDictionary(locale).admin;
  const r = routes(locale);
  const list = useAdminList<AdminPhoto>(adminApi.photos, status, page, onPage);
  const { decide, containerRef, message } = useDecisions(list, { locale, counterKey: 'pendingPhotos', counts: status === 'pending', counters });
  const [viewer, setViewer] = useState<{ url: string; alt: string } | null>(null);
  const [rejecting, setRejecting] = useState<{ photo: AdminPhoto; open: boolean } | null>(null);

  return (
    <>
      <ListFrame locale={locale} list={list} page={page} onPage={onPage} containerRef={containerRef} message={message}>
        <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
          {list.items.map((photo) => (
            <li key={photo.id} data-row className="card overflow-hidden">
              <button
                type="button"
                className="relative block aspect-[4/3] w-full bg-surface-muted"
                aria-label={a.enlarge(photo.venueName)}
                onClick={() => setViewer({ url: photo.url, alt: a.photoAlt(photo.venueName) })}
              >
                <Image src={photo.url} alt="" fill sizes="(min-width: 1024px) 22rem, (min-width: 480px) 45vw, 95vw" className="object-cover" />
              </button>
              <div className="p-3">
                <a href={r.venue(photo.venueSlug)} target="_blank" rel="noopener noreferrer" className="link font-semibold">
                  {photo.venueName}
                  <span className="sr-only"> {getDictionary(locale).common.externalLinkHint}</span>
                </a>
                <time dateTime={photo.createdAt} className="block text-sm text-ink-muted">
                  {formatDateTime(photo.createdAt, locale)}
                </time>
                {photo.status !== 'rejected' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {photo.status === 'pending' && (
                      <ActionButton
                        locale={locale}
                        icon={<Check className={ICON} aria-hidden="true" />}
                        label={a.approve}
                        subject={photo.venueName}
                        tone="primary"
                        onClick={() => void decide(photo.id, () => adminApi.decidePhoto(photo.id, 'approve'))}
                      />
                    )}
                    <ActionButton
                      locale={locale}
                      icon={<X className={ICON} aria-hidden="true" />}
                      label={a.reject}
                      subject={photo.venueName}
                      tone="danger"
                      onClick={() => setRejecting({ photo, open: true })}
                    />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </ListFrame>
      <PhotoViewer locale={locale} photo={viewer} onClose={() => setViewer(null)} />
      {rejecting && (
        <DecisionDialog
          key={rejecting.photo.id}
          locale={locale}
          open={rejecting.open}
          title={a.rejectPhotoTitle}
          body={a.rejectPhotoBody}
          confirmLabel={a.reject}
          onCancel={() => setRejecting({ ...rejecting, open: false })}
          onConfirm={() => {
            setRejecting({ ...rejecting, open: false });
            void decide(rejecting.photo.id, () => adminApi.decidePhoto(rejecting.photo.id, 'reject'));
          }}
        />
      )}
    </>
  );
}

// --- Venues ------------------------------------------------------------------------

type VenueDialog = { venue: AdminVenue; decision: 'reject' | 'suspend'; open: boolean };

export function VenuesPanel({ locale, status, page, onPage, counters }: PanelProps) {
  const t = getDictionary(locale);
  const a = t.admin;
  const r = routes(locale);
  const list = useAdminList<AdminVenue>(adminApi.venues, status, page, onPage);
  const { decide, containerRef, message } = useDecisions(list, { locale, counterKey: 'pendingVenues', counts: status === 'pending', counters });
  const [dialog, setDialog] = useState<VenueDialog | null>(null);

  return (
    <>
      <ListFrame locale={locale} list={list} page={page} onPage={onPage} containerRef={containerRef} message={message}>
        <ul className="space-y-4">
          {list.items.map((venue) => {
            const typeLabel = (t.venueTypes as Record<string, string>)[venue.venueType] ?? venue.venueType;
            return (
              <li key={venue.id} data-row className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-base font-semibold">{venue.name}</h3>
                  <span className="chip">{a.statuses[venue.status]}</span>
                </div>
                <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-ink-muted">{a.venueMeta.place}</dt>
                    <dd className="font-medium">{[venue.district, venue.city].filter(Boolean).join(', ')}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{a.venueMeta.type}</dt>
                    <dd className="font-medium">{typeLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{a.venueMeta.owner}</dt>
                    <dd className="font-medium [overflow-wrap:anywhere]">{venue.ownerDisplayName ?? (venue.ownerUserId ? venue.ownerUserId : a.noOwner)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{a.venueMeta.created}</dt>
                    <dd className="font-medium">
                      <time dateTime={venue.createdAt}>{formatDateTime(venue.createdAt, locale)}</time>
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  {venue.status === 'published' ? (
                    <a href={r.venue(venue.slug)} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1.5 text-sm">
                      {a.openVenue}
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only"> {t.common.externalLinkHint}</span>
                    </a>
                  ) : (
                    <span />
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    {venue.status === 'pending' && (
                      <ActionButton
                        locale={locale}
                        icon={<X className={ICON} aria-hidden="true" />}
                        label={a.reject}
                        subject={venue.name}
                        tone="danger"
                        onClick={() => setDialog({ venue, decision: 'reject', open: true })}
                      />
                    )}
                    {venue.status === 'published' && (
                      <ActionButton
                        locale={locale}
                        icon={<Ban className={ICON} aria-hidden="true" />}
                        label={a.suspend}
                        subject={venue.name}
                        tone="danger"
                        onClick={() => setDialog({ venue, decision: 'suspend', open: true })}
                      />
                    )}
                    {(venue.status === 'pending' || venue.status === 'suspended') && (
                      <ActionButton
                        locale={locale}
                        icon={<Check className={ICON} aria-hidden="true" />}
                        label={a.publish}
                        subject={venue.name}
                        tone="primary"
                        onClick={() => void decide(venue.id, () => adminApi.decideVenue(venue.id, 'publish'))}
                      />
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </ListFrame>
      {dialog && (
        <DecisionDialog
          key={`${dialog.venue.id}:${dialog.decision}`}
          locale={locale}
          open={dialog.open}
          title={dialog.decision === 'reject' ? a.rejectVenueTitle : a.suspendVenueTitle}
          body={dialog.decision === 'reject' ? a.rejectVenueBody : a.suspendVenueBody}
          confirmLabel={dialog.decision === 'reject' ? a.reject : a.suspend}
          withNote
          onCancel={() => setDialog({ ...dialog, open: false })}
          onConfirm={(note) => {
            setDialog({ ...dialog, open: false });
            void decide(dialog.venue.id, () => adminApi.decideVenue(dialog.venue.id, dialog.decision, note));
          }}
        />
      )}
    </>
  );
}

// --- Reports -----------------------------------------------------------------------

export function ReportsPanel({ locale, status, page, onPage, counters }: PanelProps) {
  const t = getDictionary(locale);
  const a = t.admin;
  const list = useAdminList<AdminReport>(adminApi.reports, status, page, onPage);
  const { decide, containerRef, message } = useDecisions(list, { locale, counterKey: 'openReports', counts: status === 'open', counters });
  const [removing, setRemoving] = useState<{ report: AdminReport; open: boolean } | null>(null);
  const reports = sortReports(list.items);

  return (
    <>
      <ListFrame locale={locale} list={{ ...list, items: reports }} page={page} onPage={onPage} containerRef={containerRef} message={message}>
        <ul className="space-y-4">
          {reports.map((report) => {
            const critical = report.reason === 'child_safety';
            const href = localizeTargetUrl(report.target?.url, locale);
            const subject = report.target?.title ?? a.targetTypes[report.targetType];
            return (
              <li
                key={report.id}
                data-row
                className={`card p-4 sm:p-5 ${critical ? 'border-2 border-danger bg-danger-soft' : ''}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {critical && (
                    <span className="chip bg-danger text-surface font-semibold">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      {a.childSafety}
                    </span>
                  )}
                  <span className={`chip ${critical ? 'bg-surface text-danger' : 'bg-accent-soft text-accent-strong'}`}>
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.reviewForm.reportReasons[report.reason]}
                  </span>
                  <span className="chip">{a.targetTypes[report.targetType]}</span>
                  <time dateTime={report.createdAt} className="ml-auto text-sm text-ink-muted">
                    {formatDateTime(report.createdAt, locale)}
                  </time>
                </div>
                <div className="mt-3">
                  {report.target ? (
                    <p className="font-semibold [overflow-wrap:anywhere]">
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1.5">
                          {report.target.title}
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only"> {t.common.externalLinkHint}</span>
                        </a>
                      ) : (
                        report.target.title
                      )}
                      <span className="chip ml-2 align-middle">{report.target.status}</span>
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-ink-muted">
                      <ImageOff className="h-4 w-4" aria-hidden="true" />
                      {a.targetGone}
                    </p>
                  )}
                  <p className="mt-2 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{report.details || <span className="text-ink-muted">{a.noDetails}</span>}</p>
                </div>
                {report.status === 'open' && (
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <ActionButton
                      locale={locale}
                      icon={<X className={ICON} aria-hidden="true" />}
                      label={a.dismiss}
                      subject={subject}
                      onClick={() => void decide(report.id, () => adminApi.resolveReport(report.id, 'dismiss'))}
                    />
                    <ActionButton
                      locale={locale}
                      icon={<Ban className={ICON} aria-hidden="true" />}
                      label={a.removeContent}
                      subject={subject}
                      tone="danger"
                      onClick={() => setRemoving({ report, open: true })}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </ListFrame>
      {removing && (
        <DecisionDialog
          key={removing.report.id}
          locale={locale}
          open={removing.open}
          title={a.removeContentTitle}
          body={a.removeContentBody}
          confirmLabel={a.removeContent}
          withNote
          onCancel={() => setRemoving({ ...removing, open: false })}
          onConfirm={(note) => {
            setRemoving({ ...removing, open: false });
            void decide(removing.report.id, () => adminApi.resolveReport(removing.report.id, 'remove_content', note));
          }}
        />
      )}
    </>
  );
}

export function Panel({ tab, ...props }: PanelProps & { tab: 'reviews' | 'photos' | 'venues' | 'reports' }) {
  switch (tab) {
    case 'reviews':
      return <ReviewsPanel {...props} />;
    case 'photos':
      return <PhotosPanel {...props} />;
    case 'venues':
      return <VenuesPanel {...props} />;
    case 'reports':
      return <ReportsPanel {...props} />;
  }
}
