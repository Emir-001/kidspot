'use client';

import Link from 'next/link';
import { useId, type FormEvent } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { FILTER_URL_KEYS, parseFilters, type VenueFilters } from '@/lib/filters';
import { AGE_RANGE_KEYS, PRICE_RANGES, VENUE_TYPES } from '@/lib/venue-meta';

interface FiltersFormProps {
  filters: VenueFilters;
  cities: { slug: string; name: string }[];
  locale?: Locale;
  /** Called with the parsed filters whenever the user changes or submits the form. */
  onChange: (filters: VenueFilters) => void;
  /** Mobile disclosure state (lifted so it survives the form remounting on URL change). */
  open: boolean;
  onToggle: () => void;
}

function activeCount(filters: VenueFilters): number {
  return [filters.city, filters.venueType, filters.age, filters.openNow, filters.priceRange, filters.near].filter(Boolean)
    .length;
}

/**
 * A plain GET form (works without JS). With JS, select/radio/checkbox changes
 * apply immediately; the text query applies on Enter or the submit button.
 * The form is keyed by the URL so it always reflects the current filters.
 */
export function FiltersForm({ filters, cities, locale, onChange, open, onToggle }: FiltersFormProps) {
  const t = getDictionary(locale);
  const id = useId();
  const panelId = `${id}-panel`;
  const count = activeCount(filters);

  const apply = (form: HTMLFormElement) => {
    // Any filter change resets pagination (page is not part of the form).
    onChange(parseFilters(new FormData(form)));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply(event.currentTarget);
  };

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
      className="card p-4"
    >
      {filters.near && (
        <>
          <input type="hidden" name={FILTER_URL_KEYS.lat} value={filters.near.lat} />
          <input type="hidden" name={FILTER_URL_KEYS.lng} value={filters.near.lng} />
        </>
      )}
      <div className="flex gap-2">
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
            defaultValue={filters.q ?? ''}
            placeholder={t.filters.queryPlaceholder}
            maxLength={120}
            className="input pl-10"
          />
        </div>
        <button type="submit" className="btn btn-primary shrink-0">
          {t.filters.apply}
        </button>
      </div>

      <button
        type="button"
        className="btn btn-secondary mt-3 w-full lg:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {t.filters.title}
        {count > 0 && (
          <span className="rounded-full bg-primary px-2 text-xs font-semibold leading-5 text-on-primary">{count}</span>
        )}
      </button>

      <div id={panelId} className={`${open ? 'block' : 'hidden'} mt-4 space-y-5 lg:block`}>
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
          {count > 0 || filters.q ? (
            <Link href={routes(locale).explore} className="btn btn-ghost">
              {t.filters.clear}
            </Link>
          ) : null}
        </div>
      </div>
    </form>
  );
}
