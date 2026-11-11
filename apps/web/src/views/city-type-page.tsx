import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CircleCheck, SearchX } from 'lucide-react';
import { getVenueTypeGuides } from '@/content/venue-type-guides';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { FaqList } from '@/components/faq-list';
import { JsonLd } from '@/components/json-ld';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { VenueCard } from '@/components/venue-card';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { REVALIDATE_SECONDS } from '@/lib/config';
import { getCity, getVenueList } from '@/lib/data';
import { FALLBACK_VENUES } from '@/lib/fallback-data';
import { exploreHref } from '@/lib/filters';
import { itemListJsonLd, pageMetadata } from '@/lib/seo';
import { countByType, typeFaqs, typeHeading, typeIntro } from '@/lib/seo-content';
import { cityDisplayName } from '@/lib/text';
import { seoSlugForVenueType, venueTypeFromSeoSlug } from '@/lib/venue-meta';

/** Only combinations that actually have sample venues are prebuilt (no thin pages). */
export function cityTypeStaticParams(locale: Locale): { city: string; type: string }[] {
  const seen = new Set<string>();
  const params: { city: string; type: string }[] = [];
  for (const venue of FALLBACK_VENUES) {
    const type = seoSlugForVenueType(venue.venueType, locale);
    const key = `${venue.citySlug}/${type}`;
    if (type && !seen.has(key)) {
      seen.add(key);
      params.push({ city: venue.citySlug, type });
    }
  }
  return params;
}

async function load(locale: Locale, citySlug: string, typeSlug: string) {
  const type = venueTypeFromSeoSlug(typeSlug, locale);
  if (!type) return null;
  const { data: city, source: citySource } = await getCity(citySlug);
  if (!city) return null;
  // One request for the whole city: the list for this type and the "other types" links.
  const { data, source } = await getVenueList(
    { city: city.slug },
    { limit: 100, fallbackOnly: citySource === 'fallback', revalidate: REVALIDATE_SECONDS },
  );
  const venues = data.items
    .filter((v) => v.venueType === type)
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0) || b.reviewCount - a.reviewCount);
  const otherTypes = countByType(data.items).filter((entry) => entry.type !== type);
  return { city, type, venues, otherTypes, source };
}

export async function cityTypeMetadata(locale: Locale, citySlug: string, typeSlug: string): Promise<Metadata> {
  const t = getDictionary(locale);
  const loaded = await load(locale, citySlug, typeSlug);
  if (!loaded) return { title: t.errors.notFoundTitle, robots: { index: false } };
  const { city, type, venues, source } = loaded;
  const heading = typeHeading(city, type, locale);
  return pageMetadata({
    title: t.cityType.metaTitle(heading, venues.length),
    description: t.cityType.metaDescription(heading, getVenueTypeGuides(locale)[type].checklist[0]),
    path: routes(locale).cityType(city.slug, type),
    alternates: { tr: routes('tr').cityType(city.slug, type), en: routes('en').cityType(city.slug, type) },
    locale,
    noindex: source === 'fallback' || venues.length === 0,
  });
}

export async function CityTypePage({
  locale,
  citySlug,
  typeSlug,
}: {
  locale: Locale;
  citySlug: string;
  typeSlug: string;
}) {
  const t = getDictionary(locale);
  const r = routes(locale);
  const guides = getVenueTypeGuides(locale);
  const loaded = await load(locale, citySlug, typeSlug);
  if (!loaded) notFound();
  const { city, type, venues, otherTypes, source } = loaded;
  const guide = guides[type];
  const heading = typeHeading(city, type, locale);
  const name = cityDisplayName(city.name, locale);

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        locale={locale}
        items={[
          { name: t.common.home, path: r.home },
          { name, path: r.city(city.slug) },
          { name: guide.navLabel, path: r.cityType(city.slug, type) },
        ]}
      />

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold first-letter:uppercase sm:text-4xl">{heading}</h1>
        <p className="mt-4 text-lg text-ink-muted">{typeIntro(city, type, venues, locale)}</p>
      </header>

      <div className="mt-6 empty:hidden">
        <SampleDataNotice source={source} locale={locale} />
      </div>

      <section aria-labelledby="list-title" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="list-title" className="text-2xl font-bold">
            {t.cityType.listTitle(venues.length)}
          </h2>
          {venues.length > 0 && (
            <Link href={exploreHref({ city: city.slug, venueType: type }, locale)} className="btn btn-ghost">
              {t.cityType.seeOnMap} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {venues.length === 0 ? (
          <div className="card mt-5 flex flex-col items-center px-6 py-12 text-center">
            <SearchX className="h-10 w-10 text-ink-muted" aria-hidden="true" />
            <p className="mt-4 max-w-md text-ink-muted">{t.cityType.empty(name)}</p>
            <Link href={r.city(city.slug)} className="btn btn-secondary mt-6">
              {t.explore.titleInCity(name)}
            </Link>
          </div>
        ) : (
          <>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {venues.map((venue, index) => (
                <li key={venue.id}>
                  <VenueCard venue={venue} locale={locale} priority={index === 0} />
                </li>
              ))}
            </ul>
            <JsonLd data={itemListJsonLd(venues.map((v) => ({ name: v.name, path: r.venue(v.slug) })))} />
          </>
        )}
      </section>

      <section aria-labelledby="checklist-title" className="mt-12 max-w-3xl">
        <h2 id="checklist-title" className="text-2xl font-bold">
          {guide.checklistTitle}
        </h2>
        <ul className="mt-5 space-y-3">
          {guide.checklist.map((item) => (
            <li key={item} className="flex gap-3">
              <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-12 max-w-3xl">
        <FaqList title={t.city.faqTitle} faqs={typeFaqs(city, type, venues, locale)} />
      </div>

      {otherTypes.length > 0 && (
        <nav aria-labelledby="other-types-title" className="mt-12">
          <h2 id="other-types-title" className="text-xl font-semibold">
            {t.cityType.otherCategories(name)}
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {otherTypes.map(({ type: other, count }) => (
              <li key={other}>
                <Link href={r.cityType(city.slug, other)} className="btn btn-secondary">
                  {guides[other].navLabel}
                  <span className="text-sm font-normal text-ink-muted">({count})</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
