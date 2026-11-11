import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { ExploreView } from '@/components/explore/explore-view';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { getDictionary } from '@/i18n';
import { getCities, getVenueList } from '@/lib/data';
import { hasActiveFilters, parseFilters } from '@/lib/filters';
import { pageMetadata } from '@/lib/seo';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const t = getDictionary();

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const filters = parseFilters(await searchParams);
  const { data: cities } = await getCities();
  const city = cities.find((c) => c.slug === filters.city);
  return pageMetadata({
    title: city ? t.explore.titleInCity(city.name) : t.explore.title,
    description: t.explore.description,
    // Filtered variants canonicalise to the unfiltered page and stay out of the index;
    // crawlable city/type landing pages live under /[sehir]/[tur].
    path: '/kesfet',
    noindex: hasActiveFilters(filters) || Boolean(filters.page),
  });
}

export default async function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseFilters(await searchParams);
  const [{ data: cities }, { data: result, source }] = await Promise.all([
    getCities(),
    getVenueList(filters, { revalidate: 0 }),
  ]);
  const city = cities.find((c) => c.slug === filters.city);
  const title = city ? t.explore.titleInCity(city.name) : t.explore.title;

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { name: t.common.home, path: '/' },
          { name: t.nav.explore, path: '/kesfet' },
        ]}
      />
      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-3 text-ink-muted">{t.explore.description}</p>
      </header>
      <div className="mt-5 empty:hidden">
        <SampleDataNotice source={source} />
      </div>
      <div className="mt-6">
        <ExploreView
          filters={filters}
          cities={cities.filter((c) => c.venueCount > 0).map(({ slug, name }) => ({ slug, name }))}
          venues={result.items}
          total={result.total}
          page={result.page}
          hasMore={result.hasMore}
        />
      </div>
    </div>
  );
}
