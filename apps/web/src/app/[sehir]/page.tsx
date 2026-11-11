import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Map as MapIcon } from 'lucide-react';
import { VENUE_TYPE_GUIDES } from '@/content/venue-type-guides';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { FaqList } from '@/components/faq-list';
import { JsonLd } from '@/components/json-ld';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { VenueCard } from '@/components/venue-card';
import { VenueTypeIcon } from '@/components/venue-type-icon';
import { getDictionary } from '@/i18n';
import { REVALIDATE_SECONDS } from '@/lib/config';
import { getCity, getVenueList } from '@/lib/data';
import { FALLBACK_CITIES } from '@/lib/fallback-data';
import { exploreHref } from '@/lib/filters';
import { itemListJsonLd, pageMetadata } from '@/lib/seo';
import { cityFaqs, cityIntro, countByAge, countByType } from '@/lib/seo-content';
import { turkishLocative } from '@/lib/text';
import { VENUE_TYPE_SEO_SLUGS } from '@/lib/venue-meta';

export const revalidate = 3600;

type Params = Promise<{ sehir: string }>;

const t = getDictionary();

export function generateStaticParams() {
  return FALLBACK_CITIES.map((city) => ({ sehir: city.slug }));
}

async function loadCity(slug: string) {
  const { data: city, source: citySource } = await getCity(slug);
  if (!city) return null;
  const { data, source } = await getVenueList(
    { city: city.slug },
    { limit: 100, fallbackOnly: citySource === 'fallback', revalidate: REVALIDATE_SECONDS },
  );
  return { city, venues: data.items, total: data.total, source };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { sehir } = await params;
  const loaded = await loadCity(sehir);
  if (!loaded) return { title: t.errors.notFoundTitle, robots: { index: false } };
  const { city, total, source } = loaded;
  const loc = turkishLocative(city.name);
  return pageMetadata({
    title: `${t.explore.titleInCity(city.name)}${total > 0 ? ` (${total} mekan)` : ''}`,
    description: `${loc} çocuğunuzla gidebileceğiniz restoran, kafe, park, müze ve oyun alanları. Yaşa uygunluk, temizlik ve güvenlik puanları, çalışma saatleri ve ebeveyn yorumları.`,
    path: `/${city.slug}`,
    noindex: source === 'fallback' || total === 0,
  });
}

export default async function CityPage({ params }: { params: Params }) {
  const { sehir } = await params;
  const loaded = await loadCity(sehir);
  if (!loaded) notFound();
  const { city, venues, total, source } = loaded;

  const title = t.explore.titleInCity(city.name);
  const types = countByType(venues).sort((a, b) => b.count - a.count);
  const ages = countByAge(venues);
  const top = [...venues]
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0) || b.reviewCount - a.reviewCount)
    .slice(0, 9);

  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { name: t.common.home, path: '/' },
          { name: city.name, path: `/${city.slug}` },
        ]}
      />

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-4 text-lg text-ink-muted">{cityIntro(city, venues, total)}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={exploreHref({ city: city.slug })} className="btn btn-primary">
            <MapIcon className="h-5 w-5" aria-hidden="true" />
            Haritada keşfet
          </Link>
          <Link href={exploreHref({ city: city.slug, openNow: true })} className="btn btn-secondary">
            {t.filters.openNow}
          </Link>
        </div>
      </header>

      <div className="mt-6 empty:hidden">
        <SampleDataNotice source={source} />
      </div>

      {types.length > 0 && (
        <section aria-labelledby="types-title" className="mt-12">
          <h2 id="types-title" className="text-2xl font-bold">
            Türe göre mekanlar
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {types.map(({ type, count }) => (
              <li key={type}>
                <Link
                  href={`/${city.slug}/${VENUE_TYPE_SEO_SLUGS[type]}`}
                  className="card flex items-center gap-3 p-4 transition-[border-color] duration-150 hover:border-line-strong"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <VenueTypeIcon type={type} className="h-5 w-5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">
                      {turkishLocative(city.name)} {VENUE_TYPE_GUIDES[type].plural}
                    </span>
                    <span className="text-sm text-ink-muted">{count} mekan</span>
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
          Ebeveynlerin en beğendiği mekanlar
        </h2>
        {top.length === 0 ? (
          <p className="card mt-5 p-6 text-ink-muted">
            Bu şehirde henüz listelenen mekan yok.{' '}
            <Link href="/kesfet" className="link">
              Diğer şehirlerdeki mekanlara göz atın
            </Link>
            .
          </p>
        ) : (
          <>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {top.map((venue) => (
                <li key={venue.id}>
                  <VenueCard venue={venue} />
                </li>
              ))}
            </ul>
            <JsonLd data={itemListJsonLd(top.map((v) => ({ name: v.name, path: `/mekan/${v.slug}` })))} />
            {total > top.length && (
              <p className="mt-6">
                <Link href={exploreHref({ city: city.slug })} className="btn btn-secondary">
                  {total} mekanın tamamını gör <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </p>
            )}
          </>
        )}
      </section>

      {total > 0 && (
        <section aria-labelledby="ages-title" className="mt-12">
          <h2 id="ages-title" className="text-2xl font-bold">
            Çocuğunuzun yaşına göre
          </h2>
          <ul className="mt-5 flex flex-wrap gap-3">
            {ages.map(({ key, count }) => (
              <li key={key}>
                <Link href={exploreHref({ city: city.slug, age: key })} className="btn btn-secondary">
                  {t.ageRanges[key]}
                  <span className="text-sm font-normal text-ink-muted">({count})</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-14 max-w-3xl">
        <FaqList title="Sık sorulan sorular" faqs={cityFaqs(city, venues)} />
      </div>
    </div>
  );
}
