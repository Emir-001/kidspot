'use client';

import { notFound, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { AccountApiError, accountApi, type AccountErrorKind, type Me } from '@/lib/account-api';
import { adminApi, type AdminSummary } from '@/lib/admin-api';
import {
  ADMIN_TABS,
  adminGate,
  buildAdminQuery,
  decrement,
  defaultStatus,
  parseAdminQuery,
  statusesOf,
  type AdminQuery,
  type AdminTab,
} from '@/lib/admin-state';
import { withNext } from '@/lib/auth/next-path';
import { useAuth } from '../auth/use-auth';
import { Notice } from '../form-bits';
import { Panel, type Counters } from './admin-panels';

type MeState = { kind: 'loading' } | { kind: 'ready'; role: string } | { kind: 'error'; reason: AccountErrorKind };
type SummaryState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: AdminSummary };

const SUMMARY_KEY: Record<AdminTab, keyof AdminSummary> = {
  reviews: 'pendingReviews',
  photos: 'pendingPhotos',
  venues: 'pendingVenues',
  reports: 'openReports',
};

function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <div className="skeleton h-10 w-48" />
      <div className="skeleton h-24" />
      <div className="skeleton h-64" />
    </div>
  );
}

/**
 * Moderation console. Only an admin ever sees it: everybody else gets the
 * regular 404 page (`notFound()`), so the console's existence is not leaked.
 */
export function AdminConsole({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const r = routes(locale);
  const router = useRouter();
  const auth = useAuth();
  const [me, setMe] = useState<MeState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const signedIn = auth.status === 'signedIn';
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    accountApi
      .me()
      .then((profile: Me) => active && setMe({ kind: 'ready', role: profile.role }))
      .catch((error: unknown) => {
        if (active) setMe({ kind: 'error', reason: error instanceof AccountApiError ? error.kind : 'server' });
      });
    return () => {
      active = false;
    };
  }, [signedIn, attempt]);

  const decision = adminGate({ auth: auth.status, me });
  useEffect(() => {
    if (decision === 'signIn') router.replace(withNext(r.signIn, r.admin));
  }, [decision, router, r.signIn, r.admin]);

  if (decision === 'notFound') notFound();
  if (decision === 'error') {
    return (
      <Notice tone="error" title={t.admin.gateError}>
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={() => {
            setMe({ kind: 'loading' });
            setAttempt((n) => n + 1);
          }}
        >
          {t.common.retry}
        </button>
      </Notice>
    );
  }
  if (decision !== 'allow') return <Skeleton label={t.admin.checking} />;
  return <Console locale={locale} />;
}

function Console({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const a = t.admin;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = parseAdminQuery(searchParams);
  const ids = useId();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [summary, setSummary] = useState<SummaryState>({ kind: 'loading' });
  const loadSummary = useCallback(async (quiet: boolean) => {
    if (!quiet) setSummary({ kind: 'loading' });
    try {
      setSummary({ kind: 'ready', data: await adminApi.summary() });
    } catch {
      // A failed quiet refresh keeps the optimistic numbers.
      if (!quiet) setSummary({ kind: 'error' });
    }
  }, []);
  useEffect(() => {
    // Initial counters fetch; state is set after the awaited request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSummary(false);
  }, [loadSummary]);

  const counters: Counters = {
    adjust: (key, delta) =>
      setSummary((prev) =>
        prev.kind === 'ready'
          ? { kind: 'ready', data: { ...prev.data, [key]: delta < 0 ? decrement(prev.data[key]) : prev.data[key] + delta } }
          : prev,
      ),
    refresh: () => void loadSummary(true),
  };

  const go = useCallback(
    (next: AdminQuery) => router.replace(`${pathname}${buildAdminQuery(next)}`, { scroll: false }),
    [router, pathname],
  );
  const setPage = useCallback((page: number) => go({ ...query, page }), [go, query]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = ADMIN_TABS.length - 1;
    const target =
      event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : null;
    if (target === null) return;
    event.preventDefault();
    const tab = ADMIN_TABS[target];
    go({ tab, status: defaultStatus(tab), page: 1 });
    tabRefs.current[tab]?.focus();
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">{a.title}</h1>
        <p className="mt-2 text-ink-muted">{a.lead}</p>
      </header>

      <section aria-label={a.summaryLabel}>
        {summary.kind === 'loading' && (
          <div role="status" aria-label={t.common.loading} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {ADMIN_TABS.map((tab) => (
              <div key={tab} className="skeleton h-20" />
            ))}
          </div>
        )}
        {summary.kind === 'error' && (
          <Notice tone="error">
            <p>{a.summaryError}</p>
            <button type="button" className="btn btn-secondary mt-3" onClick={() => void loadSummary(false)}>
              {t.common.retry}
            </button>
          </Notice>
        )}
        {summary.kind === 'ready' && (
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {ADMIN_TABS.map((tab) => {
              const value = summary.data[SUMMARY_KEY[tab]];
              return (
                <div key={tab} className="card p-4">
                  <dt className="text-sm text-ink-muted">{a.summary[tab]}</dt>
                  <dd className={`mt-1 text-3xl font-bold tabular-nums ${value > 0 && tab === 'reports' ? 'text-danger' : ''}`}>{value}</dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>

      <div>
        <div role="tablist" aria-label={a.tabsLabel} className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
          {ADMIN_TABS.map((tab, index) => {
            const selected = tab === query.tab;
            return (
              <button
                key={tab}
                ref={(node) => {
                  tabRefs.current[tab] = node;
                }}
                id={`${ids}-tab-${tab}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${ids}-panel`}
                tabIndex={selected ? 0 : -1}
                className={`-mb-px min-h-11 shrink-0 whitespace-nowrap rounded-t-lg border-b-2 px-4 font-semibold transition-colors ${
                  selected ? 'border-primary text-primary' : 'border-transparent text-ink-muted hover:text-ink'
                }`}
                onClick={() => !selected && go({ tab, status: defaultStatus(tab), page: 1 })}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {a.tabs[tab]}
                {summary.kind === 'ready' && (
                  <span className="chip ml-2 bg-surface-muted tabular-nums" aria-hidden="true">
                    {summary.data[SUMMARY_KEY[tab]]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div id={`${ids}-panel`} role="tabpanel" aria-labelledby={`${ids}-tab-${query.tab}`} tabIndex={-1} className="pt-5 focus:outline-none">
          <fieldset className="mb-5">
            <legend className="sr-only">{a.statusLabel}</legend>
            <div className="flex flex-wrap gap-2">
              {statusesOf(query.tab).map((status) => (
                <label key={status} className="choice-chip">
                  <input
                    type="radio"
                    name={`${ids}-status`}
                    value={status}
                    className="sr-only"
                    checked={query.status === status}
                    onChange={() => go({ tab: query.tab, status, page: 1 })}
                  />
                  {a.statuses[status as keyof typeof a.statuses]}
                </label>
              ))}
            </div>
          </fieldset>
          <Panel
            key={`${query.tab}:${query.status}`}
            tab={query.tab}
            locale={locale}
            status={query.status}
            page={query.page}
            onPage={setPage}
            counters={counters}
          />
        </div>
      </div>
    </div>
  );
}
