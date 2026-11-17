import type { MetadataRoute } from 'next';
import { locales, type Locale } from '@/i18n/config';
import { routes } from '@/i18n/routes';
import { getAllVenuesForSitemap, getCities } from '@/lib/data';
import { absoluteUrl, languageAlternates, type LocalizedPaths } from '@/lib/seo';
import type { SeoVenueType } from '@/lib/venue-meta';

export const revalidate = 3600;

type Entry = MetadataRoute.Sitemap[number];

/** One `<url>` per locale version, each listing all versions as hreflang alternates. */
function entries(
  pathFor: (locale: Locale) => string,
  priority: number,
  changeFrequency: Entry['changeFrequency'],
  only: readonly Locale[] = locales,
): Entry[] {
  const paths: LocalizedPaths = Object.fromEntries(only.map((locale) => [locale, pathFor(locale)]));
  const languages = languageAlternates(paths);
  return only.map((locale) => ({
    url: absoluteUrl(pathFor(locale)),
    changeFrequency,
    priority,
    alternates: { languages },
  }));
}

/**
 * Only indexable URLs, in Turkish and English: static pages plus city,
 * city+type and venue pages that have real (API) content. Sample data is never
 * submitted to search engines.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries = [
    ...entries((l) => routes(l).home, 1, 'weekly'),
    ...entries((l) => routes(l).explore, 0.8, 'daily'),
    ...entries((l) => routes(l).privacy, 0.2, 'yearly'),
    ...entries((l) => routes(l).terms, 0.2, 'yearly'),
  ];

  const [{ data: cities, source: citySource }, { data: venues, source: venueSource }] = await Promise.all([
    getCities(),
    getAllVenuesForSitemap(),
  ]);
  // Decision: sample-data city/type/venue pages are `noindex`, so listing them
  // would be wrong. Instead, when the API is down, re-use the last successful
  // snapshot from this server process; only a cold start with the API down
  // (e.g. a build) yields static URLs alone, and ISR (`revalidate`) replaces
  // that on the first regeneration after the API is back.
  if (citySource === 'fallback' || venueSource === 'fallback') {
    return lastGood ? [...staticEntries, ...lastGood] : staticEntries;
  }
  const dynamicEntries = buildDynamicEntries(cities, venues);
  lastGood = dynamicEntries;
  return [...staticEntries, ...dynamicEntries];
}

let lastGood: MetadataRoute.Sitemap | null = null;

function buildDynamicEntries(
  cities: Awaited<ReturnType<typeof getCities>>['data'],
  venues: Awaited<ReturnType<typeof getAllVenuesForSitemap>>['data'],
): MetadataRoute.Sitemap {
  const cityEntries = cities
    .filter((c) => c.venueCount > 0)
    .flatMap((c) => entries((l) => routes(l).city(c.slug), 0.9, 'weekly'));

  const combos = new Map<string, { city: string; type: SeoVenueType }>();
  for (const venue of venues) {
    if (venue.venueType !== 'other' && venue.citySlug) {
      combos.set(`${venue.citySlug}/${venue.venueType}`, { city: venue.citySlug, type: venue.venueType });
    }
  }
  const comboEntries = [...combos.keys()].sort().flatMap((key) => {
    const { city, type } = combos.get(key)!;
    return entries((l) => routes(l).cityType(city, type), 0.8, 'weekly');
  });
  const venueEntries = venues.flatMap((v) => entries((l) => routes(l).venue(v.slug), 0.6, 'weekly'));

  return [...cityEntries, ...comboEntries, ...venueEntries];
}
