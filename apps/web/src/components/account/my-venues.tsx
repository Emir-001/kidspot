'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useState } from 'react';
import { ExternalLink, MapPinPlus, Pencil, Store } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { accountApi } from '@/lib/account-api';
import { cityDisplayName } from '@/lib/text';
import { myVenuesFromApi, type MyVenueItem, type VenueStatus } from '@/lib/venue-form';
import { Notice } from '../form-bits';
import { VenueTypeIcon } from '../venue-type-icon';

type Load = { kind: 'loading' } | { kind: 'ready'; items: MyVenueItem[] } | { kind: 'error' };

const STATUS_CHIP: Record<VenueStatus, string> = {
  published: 'bg-success-soft',
  pending: 'bg-accent-soft text-accent-strong',
  draft: 'bg-surface-muted text-ink-muted',
  suspended: 'bg-danger-soft text-danger',
};

/** Set after add/edit (`/hesap?venue=submitted|saved`). */
export function VenueResultNotice({ locale }: { locale: Locale }) {
  const a = getDictionary(locale).account;
  const result = useSearchParams().get('venue');
  if (result === 'submitted') return <Notice tone="success">{a.venueSubmitted}</Notice>;
  if (result === 'saved') return <Notice tone="success">{a.venueSaved}</Notice>;
  return null;
}

/** "My venues": the user's own venues with status, edit links and "Add venue". */
export function MyVenuesSection({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const a = t.account;
  const r = routes(locale);
  const titleId = useId();
  const [state, setState] = useState<Load>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      setState({ kind: 'ready', items: myVenuesFromApi(await accountApi.myVenues()) });
    } catch {
      setState({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void load();
  }, [load]);

  return (
    <section aria-labelledby={titleId} id="venues" className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={titleId} className="text-lg font-semibold">
            {a.myVenues}
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">{a.myVenuesLead}</p>
        </div>
        <Link href={r.addVenue} className="btn btn-primary w-full sm:w-auto">
          <MapPinPlus className="h-4 w-4" aria-hidden="true" />
          {a.addVenue}
        </Link>
      </div>

      {state.kind === 'loading' && <div className="skeleton mt-4 h-24" role="status" aria-label={t.common.loading} />}
      {state.kind === 'error' && (
        <Notice tone="error" className="mt-4">
          <p>{a.myVenuesError}</p>
          <button type="button" className="btn btn-secondary mt-3" onClick={() => void load()}>
            {t.common.retry}
          </button>
        </Notice>
      )}
      {state.kind === 'ready' && state.items.length === 0 && (
        <div className="card mt-4 flex items-start gap-3 p-5">
          <Store className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <p className="text-sm text-ink-muted">{a.myVenuesEmpty}</p>
        </div>
      )}
      {state.kind === 'ready' && state.items.length > 0 && (
        <ul className="mt-4 space-y-3">
          {state.items.map((venue) => (
            <li key={venue.id} className="card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">{venue.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
                    <VenueTypeIcon type={venue.venueType} />
                    {t.venueTypes[venue.venueType]}
                    {venue.city && (
                      <>
                        <span aria-hidden="true">·</span>
                        {cityDisplayName(venue.city, locale)}
                      </>
                    )}
                  </p>
                </div>
                <span className={`chip shrink-0 ${STATUS_CHIP[venue.status]}`}>{a.venueStatus[venue.status]}</span>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {venue.status === 'published' && (
                  <Link href={r.venue(venue.slug)} className="btn btn-ghost" aria-label={a.viewVenueLabel(venue.name)}>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    {a.viewVenue}
                  </Link>
                )}
                <Link href={r.venueEdit(venue.slug)} className="btn btn-secondary" aria-label={a.editVenueLabel(venue.name)}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  {a.editVenue}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
