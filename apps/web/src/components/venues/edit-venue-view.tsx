'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock3, SearchX, ShieldAlert } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { accountApi } from '@/lib/account-api';
import { withNext } from '@/lib/auth/next-path';
import {
  buildUpdateBody,
  classifyVenueError,
  editableVenueFromApi,
  hasChanges,
  type EditableVenue,
  type VenueFormValues,
  type VenueSubmitError,
} from '@/lib/venue-form';
import { ConfirmDialog } from '../confirm-dialog';
import { Notice } from '../form-bits';
import { AuthComingSoon } from '../auth/auth-states';
import { useAuth } from '../auth/use-auth';
import { accountNoticeUrl } from './add-venue-view';
import { VenueForm } from './venue-form';

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; venue: EditableVenue }
  | { kind: 'notFound' }
  | { kind: 'forbidden' }
  | { kind: 'error'; reason: VenueSubmitError };

type Message = { tone: 'error' | 'info'; text: string } | null;

/** Venue page URL that shows the "saved" notice to the owner. */
export function venueUpdatedUrl(locale: Locale, slug: string): string {
  return `${routes(locale).venue(slug)}?updated=1`;
}

export function EditVenueView({ locale, slug }: { locale: Locale; slug: string }) {
  const t = getDictionary(locale);
  const v = t.venueEditor;
  const r = routes(locale);
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  // Bumped on every (re)load so the form remounts from fresh values: nothing stale survives.
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [reloading, setReloading] = useState(false);
  const sendingRef = useRef(false);
  const messageRef = useRef<HTMLDivElement>(null);

  const fetchVenue = useCallback(async (): Promise<Load> => {
    try {
      const venue = editableVenueFromApi(await accountApi.venueForViewer(slug));
      if (!venue) return { kind: 'error', reason: 'server' };
      return venue.canEdit ? { kind: 'ready', venue } : { kind: 'forbidden' };
    } catch (e) {
      const reason = classifyVenueError(e);
      if (reason === 'notFound') return { kind: 'notFound' };
      if (reason === 'forbidden') return { kind: 'forbidden' };
      return { kind: 'error', reason };
    }
  }, [slug]);

  const initialLoad = useCallback(async () => {
    setLoad({ kind: 'loading' });
    setLoad(await fetchVenue());
    setFormKey((k) => k + 1);
  }, [fetchVenue]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch once signed in
    if (auth.status === 'signedIn') void initialLoad();
    if (auth.status === 'signedOut') router.replace(withNext(r.signIn, pathname ?? r.venueEdit(slug)));
  }, [auth.status, initialLoad, router, r, pathname, slug]);

  const showMessage = (next: Message) => {
    setMessage(next);
    requestAnimationFrame(() => messageRef.current?.focus());
  };

  const submit = async (values: VenueFormValues) => {
    if (load.kind !== 'ready' || sendingRef.current) return;
    const { venue } = load;
    const body = buildUpdateBody(venue.values, values, venue.version);
    if (!hasChanges(body)) return showMessage({ tone: 'info', text: v.noChanges });

    sendingRef.current = true;
    setBusy(true);
    setMessage(null);
    let saved: EditableVenue | null;
    try {
      saved = editableVenueFromApi(await accountApi.updateVenue(venue.id, body));
    } catch (e) {
      sendingRef.current = false;
      setBusy(false);
      const reason = classifyVenueError(e);
      if (reason === 'versionConflict') return setConflictOpen(true);
      if (reason === 'forbidden') return setLoad({ kind: 'forbidden' });
      return showMessage({ tone: 'error', text: v.submitErrors[reason] });
    }
    // PRG: replace the edit page in history. Unpublished venues have no public page yet.
    const status = saved?.status ?? venue.status;
    const target = status === 'published' ? venueUpdatedUrl(locale, saved?.slug ?? venue.slug) : accountNoticeUrl(locale, 'saved');
    router.replace(target);
    router.refresh();
  };

  /** 409: drop the stale form and load the version someone else saved. */
  const reloadLatest = async () => {
    setReloading(true);
    const fresh = await fetchVenue();
    setReloading(false);
    setConflictOpen(false);
    setLoad(fresh);
    setFormKey((k) => k + 1);
    if (fresh.kind === 'ready') showMessage({ tone: 'info', text: v.reloaded });
  };

  if (auth.status === 'unavailable') return <AuthComingSoon locale={locale} />;
  if (auth.status !== 'signedIn' || load.kind === 'loading') {
    return (
      <div role="status" aria-label={v.loading} className="space-y-4">
        <div className="skeleton h-72" />
        <div className="skeleton h-80" />
      </div>
    );
  }
  if (load.kind === 'notFound' || load.kind === 'forbidden') {
    const notFound = load.kind === 'notFound';
    const Icon = notFound ? SearchX : ShieldAlert;
    return (
      <div className="card p-6 text-center sm:p-8" role="alert">
        <Icon className="mx-auto h-10 w-10 text-ink-muted" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-semibold">{notFound ? v.notFoundTitle : v.forbiddenTitle}</h2>
        <p className="mt-2 text-ink-muted">{notFound ? v.notFoundBody : v.forbiddenBody}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href={r.account} className="btn btn-primary">
            {v.backToAccount}
          </Link>
          {!notFound && (
            <Link href={r.venue(slug)} className="btn btn-secondary">
              {v.backToVenue}
            </Link>
          )}
        </div>
      </div>
    );
  }
  if (load.kind === 'error') {
    return (
      <Notice tone="error" title={v.loadError}>
        <p>{v.submitErrors[load.reason]}</p>
        <button type="button" className="btn btn-secondary mt-3" onClick={() => void initialLoad()}>
          {t.common.retry}
        </button>
      </Notice>
    );
  }

  const { venue } = load;
  return (
    <>
      <p className="-mt-3 mb-5 text-ink-muted">{v.editLead(venue.name)}</p>
      {venue.status !== 'published' && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" aria-hidden="true" />
          <p>
            <span className="font-semibold">{t.account.venueStatus[venue.status]}.</span>
            {venue.status !== 'suspended' && <> {v.pendingNote}</>}
          </p>
        </div>
      )}
      <VenueForm
        key={formKey}
        locale={locale}
        mode="edit"
        initial={venue.values}
        busy={busy}
        cancelHref={venue.status === 'published' ? r.venue(venue.slug) : r.account}
        onSubmit={(values) => void submit(values)}
        message={
          message && (
            <Notice tone={message.tone} focusRef={messageRef}>
              {message.text}
            </Notice>
          )
        }
      />

      <ConfirmDialog
        open={conflictOpen}
        title={v.conflictTitle}
        confirmLabel={v.conflictReload}
        busyLabel={v.conflictReloading}
        cancelLabel={v.conflictLater}
        busy={reloading}
        onConfirm={() => void reloadLatest()}
        onCancel={() => setConflictOpen(false)}
      >
        <p>{v.conflictBody}</p>
        <p className="text-ink-muted">{v.conflictKeepNote}</p>
      </ConfirmDialog>
    </>
  );
}
