import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Map as MapIcon } from 'lucide-react';
import { getVenueTypeGuides } from '@/content/venue-type-guides';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { FaqList } from '@/components/faq-list';
import { JsonLd } from '@/components/json-ld';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { VenueCard } from '@/components/venue-card';
import { VenueTypeIcon } from '@/components/venue-type-icon';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { REVALIDATE_SECONDS } from '@/lib/config';
import { getCity, getVenueList } from '@/lib/data';
import { FALLBACK_CITIES } from '@/lib/fallback-data';
import { exploreHref } from '@/lib/filters';
import { itemListJsonLd, pageMetadata } from '@/lib/seo';
import { cityFaqs, cityIntro, countByAge, countByType, typeHeading } from '@/lib/seo-content';
import { cityDisplayName } from '@/lib/text';

/** Sample cities are prebuilt; API-only cities render on demand. */
export function cityStaticParams() {
  return FALLBACK_CITIES.map((city) => city.slug);
}

export async function loadCity(slug: string) {
  const { data: city, source: citySource } = await getCity(slug);
  if (!city) return null;
  const { data, source } = await getVenueList(
    { city: city.slug },
    { limit: 100, fallbackOnly: citySource === 'fallback', revalidate: REVALIDATE_SECONDS },
  );
  return { city, venues: data.items, total: data.total, source };
}

export async function cityMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const t = getDictionary(locale);
  const loaded = await loadCity(slug);
  if (!loaded) return { title: t.errors.notFoundTitle, robots: { index: false } };
  const { city, total, source } = loaded;
  const name = cityDisplayName(city.name, locale);
  return pageMetadata({
    title: t.city.metaTitle(name, total),
    description: t.city.metaDescription(name),
    path: routes(locale).city(city.slug),
    alternates: { tr: routes('tr').city(city.slug), en: routes('en').city(city.slug) },
    locale,
    noindex: source === 'fallback' || total === 0,
  });
}

export async function CityPage({ locale, slug }: { locale: Locale; slug: string }) {
  const t = getDictionary(locale);
  const r = routes(locale);
  const guides = getVenueTypeGuides(locale);
  const loaded = await loadCity(slug);
  if (!loaded) notFound();
  const { city, venues, total, source } = loaded;
  const name = cityDisplayName(city.name, locale);

  const types = countByType(venues).sort((a, b) => b.count - a.count);
  const ages = countByAge(venues);
  const top = [...venues]
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0) || b.reviewCount - a.reviewCount)
    .slice(0, 9);

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        locale={locale}
        items={[
          { name: t.common.home, path: r.home },
          { name, path: r.city(city.slug) },
        ]}
      />

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold sm:text-4xl">{t.explore.titleInCity(name)}</h1>
        <p className="mt-4 text-lg text-ink-muted">{cityIntro(city, venues, total, locale)}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={exploreHref({ city: city.slug }, locale)} className="btn btn-primary">
            <MapIcon className="h-5 w-5" aria-hidden="true" />
            {t.city.exploreOnMap}
          </Link>
          <Link href={exploreHref({ city: city.slug, openNow: true }, locale)} className="btn btn-secondary">
            {t.filters.openNow}
          </Link>
        </div>
      </header>

      <div className="mt-6 empty:hidden">
        <SampleDataNotice source={source} locale={locale} />
      </div>

      {types.length > 0 && (
        <section aria-labelledby="types-title" className="mt-12">
          <h2 id="types-title" className="text-2xl font-bold">
            {t.city.byType}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {types.map(({ type, count }) => (
              <li key={type}>
                <Link
                  href={r.cityType(city.slug, type)}
                  className="card flex items-center gap-3 p-4 transition-[border-color] duration-150 hover:border-line-strong"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <VenueTypeIcon type={type} className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold first-letter:uppercase">
                      {locale === 'tr' ? typeHeading(city, type, locale) : guides[type].navLabel}
                    </span>
                    <span className="text-sm text-ink-muted">{t.city.venueCount(count)}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="top-title" className="mt-12">
        <h2 id="top-title" className="text-2xl font-bold">
          {t.city.topTitle}
        </h2>
        {top.length === 0 ? (
          <p className="card mt-5 p-6 text-ink-muted">
            {t.city.emptyPrefix}{' '}
            <Link href={r.explore} className="link">
              {t.city.emptyLink}
            </Link>
            .
          </p>
        ) : (
          <>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {top.map((venue) => (
                <li key={venue.id}>
                  <VenueCard venue={venue} locale={locale} />
                </li>
              ))}
            </ul>
            <JsonLd data={itemListJsonLd(top.map((v) => ({ name: v.name, path: r.venue(v.slug) })))} />
            {total > top.length && (
              <p className="mt-6">
                <Link href={exploreHref({ city: city.slug }, locale)} className="btn btn-secondary">
                  {t.city.seeAll(total)} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </p>
            )}
          </>
        )}
      </section>

      {total > 0 && (
        <section aria-labelledby="ages-title" className="mt-12">
          <h2 id="ages-title" className="text-2xl font-bold">
            {t.city.byAge}
          </h2>
          <ul className="mt-5 flex flex-wrap gap-3">
            {ages.map(({ key, count }) => (
              <li key={key}>
                <Link href={exploreHref({ city: city.slug, age: key }, locale)} className="btn btn-secondary">
                  {t.ageRanges[key]}
                  <span className="text-sm font-normal text-ink-muted">({count})</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-14 max-w-3xl">
        <FaqList title={t.city.faqTitle} faqs={cityFaqs(city, venues, locale)} />
      </div>
    </div>
  );
}
