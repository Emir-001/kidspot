'use client';

import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';
import { Search } from 'lucide-react';
import { defaultLocale, getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { track } from '@/lib/analytics';
import { exploreHref, parseFilters } from '@/lib/filters';
import { VENUE_TYPES } from '@/lib/venue-meta';

interface SearchBoxProps {
  cities: { slug: string; name: string }[];
  locale?: Locale;
}

/**
 * City + venue type search. A plain GET form to `/kesfet` (works without JS);
 * with JS it navigates client-side and drops empty params from the URL.
 */
export function SearchBox({ cities, locale = defaultLocale }: SearchBoxProps) {
  const t = getDictionary(locale);
  const router = useRouter();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const filters = parseFilters(new FormData(event.currentTarget));
    track('search_submitted', { city: filters.city ?? 'all', type: filters.venueType ?? 'all' });
    router.push(exploreHref(filters, locale));
  };

  return (
    <form
      action={routes(locale).explore}
      method="get"
      role="search"
      onSubmit={onSubmit}
      className="card grid gap-3 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-4"
    >
      <div>
        <label htmlFor="search-city" className="field-label">
          {t.search.cityLabel}
        </label>
        <select id="search-city" name="sehir" className="input" defaultValue="">
          <option value="">{t.search.allCities}</option>
          {cities.map((city) => (
            <option key={city.slug} value={city.slug}>
              {city.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="search-type" className="field-label">
          {t.search.typeLabel}
        </label>
        <select id="search-type" name="tur" className="input" defaultValue="">
          <option value="">{t.search.allTypes}</option>
          {VENUE_TYPES.filter((type) => type !== 'other').map((type) => (
            <option key={type} value={type}>
              {t.venueTypes[type]}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn btn-primary w-full sm:w-auto">
        <Search className="h-5 w-5" aria-hidden="true" />
        {t.search.submit}
      </button>
    </form>
  );
}
