import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { ExploreView } from '@/components/explore/explore-view';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { getCities, getVenueList } from '@/lib/data';
import { hasActiveFilters, parseFilters, type VenueFilters } from '@/lib/filters';
import { pageMetadata } from '@/lib/seo';
import { cityDisplayName } from '@/lib/text';
import type { City } from '@/lib/types';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function exploreTitle(locale: Locale, filters: VenueFilters, cities: City[]): string {
  const t = getDictionary(locale);
  if (filters.near) return t.explore.titleNearby;
  const city = cities.find((c) => c.slug === filters.city);
  return city ? t.explore.titleInCity(cityDisplayName(city.name, locale)) : t.explore.title;
}

export async function exploreMetadata(locale: Locale, searchParams: SearchParams): Promise<Metadata> {
  const t = getDictionary(locale);
  const filters = parseFilters(await searchParams);
  const { data: cities } = await getCities();
  return pageMetadata({
    title: exploreTitle(locale, filters, cities),
    description: t.explore.description,
    // Filtered variants (including a shared location) canonicalise to the
    // unfiltered page and stay out of the index; city/type pages are the
    // crawlable landing pages.
    path: routes(locale).explore,
    alternates: { tr: routes('tr').explore, en: routes('en').explore },
    locale,
    noindex: hasActiveFilters(filters) || Boolean(filters.page),
  });
}

export async function ExplorePage({ locale, searchParams }: { locale: Locale; searchParams: SearchParams }) {
  const t = getDictionary(locale);
  const r = routes(locale);
  const filters = parseFilters(await searchParams);
  const [{ data: cities }, { data: result, source }] = await Promise.all([
    getCities(),
    getVenueList(filters, { revalidate: 0 }),
  ]);

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        locale={locale}
        items={[
          { name: t.common.home, path: r.home },
          { name: t.nav.explore, path: r.explore },
        ]}
      />
      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold sm:text-4xl">{exploreTitle(locale, filters, cities)}</h1>
        <p className="mt-3 text-ink-muted">{t.explore.description}</p>
      </header>
      <div className="mt-5 empty:hidden">
        <SampleDataNotice source={source} locale={locale} />
      </div>
      <div className="mt-6">
        <ExploreView
          locale={locale}
          filters={filters}
          cities={cities
            .filter((c) => c.venueCount > 0)
            .map(({ slug, name }) => ({ slug, name: cityDisplayName(name, locale) }))}
          venues={result.items}
          total={result.total}
          page={result.page}
          hasMore={result.hasMore}
        />
      </div>
    </div>
  );
}
