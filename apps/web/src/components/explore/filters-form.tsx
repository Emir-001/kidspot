'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useSyncExternalStore, type FormEvent, type KeyboardEvent, type Ref } from 'react';
import { ArrowRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { FILTER_URL_KEYS, parseFilters, type VenueFilters } from '@/lib/filters';
import { AGE_RANGE_KEYS, PRICE_RANGES, VENUE_TYPES } from '@/lib/venue-meta';

/** Below `lg` the filter panel is a bottom sheet; from `lg` up it is always open inside the card. */
const SHEET_QUERY = '(max-width: 1023.98px)';

function subscribeSheet(callback: () => void) {
  const mql = window.matchMedia(SHEET_QUERY);
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled])';

interface FiltersFormProps {
  filters: VenueFilters;
  cities: { slug: string; name: string }[];
  locale?: Locale;
  /** Called with the parsed filters whenever the user changes or submits the form. */
  onChange: (filters: VenueFilters) => void;
  /** Sheet state (lifted so it survives the form remounting on URL change). */
  open: boolean;
  onClose: () => void;
  /** Id of the panel, referenced by the toggle buttons' `aria-controls`. */
  panelId: string;
  /** Label of the sheet's "done" button, e.g. "Show 24 places". */
  resultLabel: string;
  /** Phones in map view: hide the search row (the map takes the whole screen). */
  hideSearchOnMobile?: boolean;
}

export function activeFilterCount(filters: VenueFilters): number {
  return [filters.city, filters.venueType, filters.age, filters.openNow, filters.priceRange, filters.near].filter(Boolean)
    .length;
}

/** "Filters (n)" button that opens the sheet (below `lg` only). */
export function FiltersToggle({
  filters,
  locale,
  open,
  panelId,
  onClick,
  className = '',
  ref,
}: {
  filters: VenueFilters;
  locale?: Locale;
  open: boolean;
  panelId: string;
  onClick: () => void;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  const t = getDictionary(locale).filters;
  const count = activeFilterCount(filters);
  return (
    <button
      ref={ref}
      type="button"
      className={`btn btn-secondary px-3 ${className}`}
      aria-expanded={open}
      aria-controls={panelId}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
      {t.title}
      {count > 0 && (
        <>
          <span className="rounded-full bg-primary px-2 text-xs font-semibold leading-5 text-on-primary" aria-hidden="true">
            {count}
          </span>
          <span className="sr-only">{t.activeCount(count)}</span>
        </>
      )}
    </button>
  );
}

/**
 * A plain GET form (works without JS). With JS, select/radio/checkbox changes
 * apply immediately; the text query applies on Enter or the submit button.
 * The form is keyed by the URL so it always reflects the current filters.
 *
 * Below `lg` only the search row is inline; the other filters live in a
 * bottom sheet (a modal dialog: focus moves in, Tab is trapped, Escape or the
 * backdrop closes it and focus returns to the button that opened it). The
 * sheet stays inside the <form>, so its fields are submitted and observed
 * exactly like the desktop panel.
 */
export function FiltersForm({
  filters,
  cities,
  locale,
  onChange,
  open,
  onClose,
  panelId,
  resultLabel,
  hideSearchOnMobile = false,
}: FiltersFormProps) {
  const t = getDictionary(locale);
  const id = useId();
  const titleId = `${id}-sheet-title`;
  const count = activeFilterCount(filters);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isSheet = useSyncExternalStore(
    subscribeSheet,
    () => window.matchMedia(SHEET_QUERY).matches,
    () => false,
  );
  const sheetOpen = open && isSheet;

  // Modal sheet: move focus in, lock the page scroll, give focus back on close.
  useEffect(() => {
    if (!sheetOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      root.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [sheetOpen]);

  const onSheetKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!sheetOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const apply = (form: HTMLFormElement) => {
    // Any filter change resets pagination (page is not part of the form).
    onChange(parseFilters(new FormData(form)));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply(event.currentTarget);
  };

  const clearHref = routes(locale).explore;
  const canClear = count > 0 || Boolean(filters.q);

  return (
    <form
      action={routes(locale).explore}
      method="get"
      role="search"
      aria-label={t.filters.title}
      onSubmit={onSubmit}
      onChange={(event) => {
        const target = event.target as HTMLElement;
        if (target instanceof HTMLInputElement && target.type === 'search') return;
        apply(event.currentTarget);
      }}
      className="card p-4 max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none"
    >
      {filters.near && (
        <>
          <input type="hidden" name={FILTER_URL_KEYS.lat} value={filters.near.lat} />
          <input type="hidden" name={FILTER_URL_KEYS.lng} value={filters.near.lng} />
        </>
      )}
      <div className={`flex gap-2 ${hideSearchOnMobile ? 'max-md:hidden' : ''}`}>
        <div className="relative flex-1">
          <label htmlFor={`${id}-q`} className="sr-only">
            {t.filters.queryLabel}
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id={`${id}-q`}
            name={FILTER_URL_KEYS.q}
            type="search"
            enterKeyHint="search"
            defaultValue={filters.q ?? ''}
            placeholder={t.filters.queryPlaceholder}
            maxLength={120}
            className="input pl-10"
          />
        </div>
        <button type="submit" className="btn btn-primary shrink-0 max-md:w-11 max-md:px-0">
          <ArrowRight className="h-5 w-5 md:hidden" aria-hidden="true" />
          <span className="max-md:sr-only">{t.filters.apply}</span>
        </button>
      </div>

      {sheetOpen && (
        <div
          className="ks-sheet-backdrop fixed inset-0 z-50 bg-[rgb(var(--shadow-color)/0.45)] lg:hidden"
          aria-hidden="true"
          onClick={onClose}
        />
      )}

      <div
        id={panelId}
        ref={panelRef}
        role={sheetOpen ? 'dialog' : undefined}
        aria-modal={sheetOpen || undefined}
        aria-labelledby={sheetOpen ? titleId : undefined}
        onKeyDown={onSheetKeyDown}
        className={`${open ? 'max-lg:flex' : 'max-lg:hidden'} ks-sheet max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:mx-auto max-lg:max-h-[85dvh] max-lg:max-w-xl max-lg:flex-col max-lg:rounded-t-2xl max-lg:border max-lg:border-line max-lg:bg-surface max-lg:shadow-[0_-8px_32px_rgb(var(--shadow-color)/0.2)] lg:mt-4 lg:block`}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-1 pl-4 pr-1 lg:hidden">
          <h2 id={titleId} className="text-base font-semibold">
            {t.filters.title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="btn btn-ghost h-11 w-11 p-0 text-ink"
            aria-label={t.filters.close}
            onClick={onClose}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 max-lg:min-h-0 max-lg:flex-1 max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={`${id}-city`} className="field-label">
                {t.search.cityLabel}
              </label>
              <select
                id={`${id}-city`}
                name={FILTER_URL_KEYS.city}
                defaultValue={filters.city ?? ''}
                className="input"
              >
                <option value="">{t.search.allCities}</option>
                {cities.map((city) => (
                  <option key={city.slug} value={city.slug}>
                    {city.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-type`} className="field-label">
                {t.filters.type}
              </label>
              <select
                id={`${id}-type`}
                name={FILTER_URL_KEYS.venueType}
                defaultValue={filters.venueType ?? ''}
                className="input"
              >
                <option value="">{t.search.allTypes}</option>
                {VENUE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t.venueTypes[type]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-price`} className="field-label">
                {t.filters.price}
              </label>
              <select
                id={`${id}-price`}
                name={FILTER_URL_KEYS.priceRange}
                defaultValue={filters.priceRange ?? ''}
                className="input"
              >
                <option value="">{t.filters.anyPrice}</option>
                {PRICE_RANGES.map((price) => (
                  <option key={price} value={price}>
                    {t.priceRanges[price]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="field-label">{t.filters.age}</legend>
            <div className="flex flex-wrap gap-2">
              {(['', ...AGE_RANGE_KEYS] as const).map((key) => (
                <label key={key || 'any'} className="choice-chip">
                  <input
                    type="radio"
                    name={FILTER_URL_KEYS.age}
                    value={key}
                    defaultChecked={(filters.age ?? '') === key}
                    className="sr-only"
                  />
                  {key === '' ? t.filters.anyAge : t.ageRanges[key]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                name={FILTER_URL_KEYS.openNow}
                value="1"
                defaultChecked={Boolean(filters.openNow)}
                className="h-5 w-5 cursor-pointer accent-[var(--primary)]"
              />
              {t.filters.openNow}
            </label>
            {canClear ? (
              <Link href={clearHref} className="btn btn-ghost max-lg:hidden">
                {t.filters.clear}
              </Link>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-line px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 lg:hidden">
          {canClear && (
            <Link href={clearHref} className="btn btn-secondary">
              {t.filters.clear}
            </Link>
          )}
          <button type="button" className="btn btn-primary flex-1" onClick={onClose}>
            {resultLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
