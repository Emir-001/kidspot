import type { MetadataRoute } from 'next';
import { getAllVenuesForSitemap, getCities } from '@/lib/data';
import { absoluteUrl, languageAlternates } from '@/lib/seo';
import { seoSlugForVenueType } from '@/lib/venue-meta';

export const revalidate = 3600;

function entry(
  path: string,
  priority: number,
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
): MetadataRoute.Sitemap[number] {
  return {
    url: absoluteUrl(path),
    changeFrequency,
    priority,
    alternates: { languages: languageAlternates(path) },
  };
}

/**
 * Only indexable URLs: static pages plus city, city+type and venue pages that
 * have real (API) content. Sample data is never submitted to search engines.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries = [
    entry('/', 1, 'weekly'),
    entry('/kesfet', 0.8, 'daily'),
    entry('/gizlilik', 0.2, 'yearly'),
    entry('/kullanim-kosullari', 0.2, 'yearly'),
  ];

  const [{ data: cities, source: citySource }, { data: venues, source: venueSource }] = await Promise.all([
    getCities(),
    getAllVenuesForSitemap(),
  ]);
  if (citySource === 'fallback' || venueSource === 'fallback') return staticEntries;

  const cityEntries = cities.filter((c) => c.venueCount > 0).map((c) => entry(`/${c.slug}`, 0.9, 'weekly'));

  const combos = new Set<string>();
  for (const venue of venues) {
    const typeSlug = seoSlugForVenueType(venue.venueType);
    if (typeSlug && venue.citySlug) combos.add(`/${venue.citySlug}/${typeSlug}`);
  }
  const comboEntries = [...combos].sort().map((path) => entry(path, 0.8, 'weekly'));
  const venueEntries = venues.map((v) => entry(`/mekan/${v.slug}`, 0.6, 'weekly'));

  return [...staticEntries, ...cityEntries, ...comboEntries, ...venueEntries];
}
