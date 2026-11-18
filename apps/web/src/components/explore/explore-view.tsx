'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useSyncExternalStore, useTransition } from 'react';
import { ChevronLeft, ChevronRight, List, Map as MapIcon, SearchX } from 'lucide-react';
import { defaultLocale, getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { track } from '@/lib/analytics';
import { exploreHref, type GeoPoint, type VenueFilters } from '@/lib/filters';
import { formatPlace } from '@/lib/format';
import type { WebVenueSummary } from '@/lib/types';
import { VenueCard } from '../venue-card';
import { FiltersForm } from './filters-form';
import { NearbyButton } from './nearby-button';

const VenueMap = dynamic(() => import('../venue-map').then((m) => m.VenueMap), {
  ssr: false,
  loading: () => <div className="skeleton h-full min-h-80 w-full rounded-2xl" />,
});

const DESKTOP_QUERY = '(min-width: 1024px)';

function subscribeDesktop(callback: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

interface ExploreViewProps {
  filters: VenueFilters;
  cities: { slug: string; name: string }[];
  venues: WebVenueSummary[];
  total: number;
  page: number;
  hasMore: boolean;
  locale?: Locale;
}

export function ExploreView({
  filters,
  cities,
  venues,
  total,
  page,
  hasMore,
  locale = defaultLocale,
}: ExploreViewProps) {
  const t = getDictionary(locale);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [view, setView] = useState<'list' | 'map'>('list');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );

  const mapVenues = useMemo(
    () =>
      venues.map((v) => ({
        id: v.id,
        slug: v.slug,
        name: v.name,
        lat: v.lat,
        lng: v.lng,
        href: routes(locale).venue(v.slug),
        subtitle: [t.venueTypes[v.venueType], formatPlace(v, locale)].filter(Boolean).join(' · '),
      })),
    [venues, t, locale],
  );

  // The filter form is uncontrolled. Remount it only when the URL changes from
  // the outside (clear link, back button, pagination) — never after the user's
  // own change, so keyboard focus stays on the control they just used.
  const formKey = exploreHref(filters, locale);
  const [prevFormKey, setPrevFormKey] = useState(formKey);
  const [emittedKey, setEmittedKey] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  if (formKey !== prevFormKey) {
    setPrevFormKey(formKey);
    if (formKey !== emittedKey) setFormVersion((v) => v + 1);
  }

  const navigate = (next: VenueFilters, { remountForm = false } = {}) => {
    const href = exploreHref(next, locale);
    // Which filters are active, never their values (free-text query and coordinates stay private).
    track('explore_filters_changed', {
      filters: Object.entries(next).filter(([key, value]) => key !== 'page' && value !== undefined).map(([key]) => key),
    });
    // Changes made outside the form (location) must remount it so its
    // uncontrolled fields and hidden lat/lng inputs reflect the new URL.
    setEmittedKey(remountForm ? null : href);
    startTransition(() => {
      router.replace(href, { scroll: false });
    });
  };

  // A location search replaces the city filter: "near me" and another city rarely overlap.
  const searchNear = (near: GeoPoint) =>
    navigate({ ...filters, city: undefined, near, page: undefined }, { remountForm: true });
  const clearNear = () => navigate({ ...filters, near: undefined, page: undefined }, { remountForm: true });

  // Load MapLibre only when the map is actually visible.
  const showMap = isDesktop || view === 'map';

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="min-w-0 space-y-5">
        <NearbyButton active={Boolean(filters.near)} locale={locale} onLocate={searchNear} onClear={clearNear} />
        <FiltersForm
          key={formVersion}
          filters={filters}
          cities={cities}
          locale={locale}
          onChange={navigate}
          open={filtersOpen}
          onToggle={() => setFiltersOpen((v) => !v)}
        />

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium" aria-live="polite" aria-atomic="true">
            {isPending ? t.filters.updating : t.explore.resultCount(total)}
          </p>
          <div role="group" aria-label={t.explore.viewToggleLabel} className="inline-flex rounded-xl border border-line-strong p-1 lg:hidden">
            <button
              type="button"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
              className="btn min-h-10 px-3 py-1.5 aria-pressed:bg-primary aria-pressed:text-on-primary"
            >
              <List className="h-4 w-4" aria-hidden="true" />
              {t.explore.viewList}
            </button>
            <button
              type="button"
              aria-pressed={view === 'map'}
              onClick={() => setView('map')}
              className="btn min-h-10 px-3 py-1.5 aria-pressed:bg-primary aria-pressed:text-on-primary"
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              {t.explore.viewMap}
            </button>
          </div>
        </div>

        <div
          aria-busy={isPending}
          className={`transition-opacity duration-150 ${isPending ? 'opacity-60' : ''} ${view === 'map' ? 'hidden lg:block' : ''}`}
        >
          {venues.length === 0 ? (
            <div className="card flex flex-col items-center px-6 py-12 text-center">
              <SearchX className="h-10 w-10 text-ink-muted" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-semibold">{t.explore.emptyTitle}</h2>
              <p className="mt-2 max-w-sm text-sm text-ink-muted">
                {filters.near ? t.explore.emptyNearbyBody : t.explore.emptyBody}
              </p>
              <Link href={routes(locale).explore} className="btn btn-secondary mt-6">
                {t.filters.clear}
              </Link>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {venues.map((venue, index) => (
                <li key={venue.id}>
                  <VenueCard venue={venue} locale={locale} headingLevel="h2" showOpenNow priority={index < 2} />
                </li>
              ))}
            </ul>
          )}

          {(page > 1 || hasMore) && (
            <nav aria-label={t.explore.pagination} className="mt-6 flex items-center justify-between gap-3">
              {page > 1 ? (
                <Link href={exploreHref({ ...filters, page: page - 1 }, locale)} className="btn btn-secondary" rel="prev">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  {t.explore.previous}
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-ink-muted">{t.explore.pageOf(page)}</span>
              {hasMore ? (
                <Link href={exploreHref({ ...filters, page: page + 1 }, locale)} className="btn btn-secondary" rel="next">
                  {t.explore.next}
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      </div>

      <div className={`${view === 'list' ? 'hidden lg:block' : ''}`}>
        <div className="lg:sticky lg:top-20">
          {showMap && (
            <VenueMap
              venues={mapVenues}
              locale={locale}
              className="h-[70dvh] min-h-80 lg:h-[calc(100dvh-7rem)]"
            />
          )}
        </div>
      </div>
    </div>
  );
}
