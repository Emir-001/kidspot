import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CircleCheck, SearchX } from 'lucide-react';
import { VENUE_TYPE_GUIDES } from '@/content/venue-type-guides';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { FaqList } from '@/components/faq-list';
import { JsonLd } from '@/components/json-ld';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { VenueCard } from '@/components/venue-card';
import { getDictionary } from '@/i18n';
import { REVALIDATE_SECONDS } from '@/lib/config';
import { getCity, getVenueList } from '@/lib/data';
import { FALLBACK_VENUES } from '@/lib/fallback-data';
import { exploreHref } from '@/lib/filters';
import { itemListJsonLd, pageMetadata } from '@/lib/seo';
import { countByType, typeFaqs, typeIntro } from '@/lib/seo-content';
import { turkishLocative } from '@/lib/text';
import { VENUE_TYPE_SEO_SLUGS, seoSlugForVenueType, venueTypeFromSeoSlug } from '@/lib/venue-meta';

export const revalidate = 3600;

type Params = Promise<{ sehir: string; tur: string }>;

const t = getDictionary();

/** Only combinations that actually have venues are prebuilt (no thin pages). */
export function generateStaticParams() {
  const seen = new Set<string>();
  const params: { sehir: string; tur: string }[] = [];
  for (const venue of FALLBACK_VENUES) {
    const tur = seoSlugForVenueType(venue.venueType);
    const key = `${venue.citySlug}/${tur}`;
    if (tur && !seen.has(key)) {
      seen.add(key);
      params.push({ sehir: venue.citySlug, tur });
    }
  }
  return params;
}

async function load(sehir: string, tur: string) {
  const type = venueTypeFromSeoSlug(tur);
  if (!type) return null;
  const { data: city, source: citySource } = await getCity(sehir);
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

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { sehir, tur } = await params;
  const loaded = await load(sehir, tur);
  if (!loaded) return { title: t.errors.notFoundTitle, robots: { index: false } };
  const { city, type, venues, source } = loaded;
  const guide = VENUE_TYPE_GUIDES[type];
  const heading = `${turkishLocative(city.name)} ${guide.plural}`;
  return pageMetadata({
    title: venues.length > 0 ? `${heading} (${venues.length} mekan)` : heading,
    description: `${heading}: yaş uygunluğu, fiyat, olanaklar ve gerçek ebeveyn yorumlarıyla karşılaştırın. ${guide.checklist[0]}`,
    path: `/${city.slug}/${tur}`,
    noindex: source === 'fallback' || venues.length === 0,
  });
}

export default async function CityTypePage({ params }: { params: Params }) {
  const { sehir, tur } = await params;
  const loaded = await load(sehir, tur);
  if (!loaded) notFound();
  const { city, type, venues, otherTypes, source } = loaded;
  const guide = VENUE_TYPE_GUIDES[type];
  const heading = `${turkishLocative(city.name)} ${guide.plural}`;

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { name: t.common.home, path: '/' },
          { name: city.name, path: `/${city.slug}` },
          { name: guide.navLabel, path: `/${city.slug}/${tur}` },
        ]}
      />

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold first-letter:uppercase sm:text-4xl">{heading}</h1>
        <p className="mt-4 text-lg text-ink-muted">{typeIntro(city, type, venues)}</p>
      </header>

      <div className="mt-6 empty:hidden">
        <SampleDataNotice source={source} />
      </div>

      <section aria-labelledby="list-title" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="list-title" className="text-2xl font-bold">
            {venues.length > 0 ? `${venues.length} mekan` : 'Mekanlar'}
          </h2>
          {venues.length > 0 && (
            <Link href={exploreHref({ city: city.slug, venueType: type })} className="btn btn-ghost">
              Haritada gör <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {venues.length === 0 ? (
          <div className="card mt-5 flex flex-col items-center px-6 py-12 text-center">
            <SearchX className="h-10 w-10 text-ink-muted" aria-hidden="true" />
            <p className="mt-4 max-w-md text-ink-muted">
              {turkishLocative(city.name)} bu kategoride henüz mekan yok. Yeni mekanları ebeveyn geri bildirimleriyle
              ekliyoruz.
            </p>
            <Link href={`/${city.slug}`} className="btn btn-secondary mt-6">
              {t.explore.titleInCity(city.name)}
            </Link>
          </div>
        ) : (
          <>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {venues.map((venue, index) => (
                <li key={venue.id}>
                  <VenueCard venue={venue} priority={index === 0} />
                </li>
              ))}
            </ul>
            <JsonLd data={itemListJsonLd(venues.map((v) => ({ name: v.name, path: `/mekan/${v.slug}` })))} />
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
        <FaqList title="Sık sorulan sorular" faqs={typeFaqs(city, type, venues)} />
      </div>

      {otherTypes.length > 0 && (
        <nav aria-labelledby="other-types-title" className="mt-12">
          <h2 id="other-types-title" className="text-xl font-semibold">
            {city.name} için diğer kategoriler
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {otherTypes.map(({ type: other, count }) => (
              <li key={other}>
                <Link href={`/${city.slug}/${VENUE_TYPE_SEO_SLUGS[other]}`} className="btn btn-secondary">
                  {VENUE_TYPE_GUIDES[other].navLabel}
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
