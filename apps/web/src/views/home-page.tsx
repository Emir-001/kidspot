import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowRight,
  BadgeCheck,
  HeartHandshake,
  MapPinned,
  MessageSquareText,
  Route,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { JsonLd } from '@/components/json-ld';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { SearchBox } from '@/components/search-box';
import { VenueCard } from '@/components/venue-card';
import { WaitlistForm } from '@/components/waitlist-form';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { getCities, getVenueList } from '@/lib/data';
import { pageMetadata, websiteJsonLd } from '@/lib/seo';
import { cityDisplayName } from '@/lib/text';

export function homeMetadata(locale: Locale): Metadata {
  const t = getDictionary(locale);
  return pageMetadata({
    title: t.meta.defaultTitle,
    description: t.meta.description,
    path: routes(locale).home,
    alternates: { tr: routes('tr').home, en: routes('en').home },
    locale,
    absoluteTitle: true,
  });
}

const STEP_ICONS = [SlidersHorizontal, MessageSquareText, Route];
const TRUST_ICONS = [MessageSquareText, BadgeCheck, ShieldCheck, HeartHandshake];

export async function HomePage({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const h = t.home;
  const r = routes(locale);
  const [{ data: cities, source: citySource }, { data: featured, source: venueSource }] = await Promise.all([
    getCities(),
    getVenueList({}, { limit: 3, revalidate: 3600 }),
  ]);
  const activeCities = cities
    .filter((c) => c.venueCount > 0)
    .map((c) => ({ ...c, name: cityDisplayName(c.name, locale) }));
  const source = citySource === 'fallback' || venueSource === 'fallback' ? 'fallback' : 'api';

  return (
    <>
      <JsonLd data={websiteJsonLd(locale)} />

      {/* Hero ------------------------------------------------------------- */}
      <section
        aria-labelledby="hero-title"
        className="border-b border-line bg-gradient-to-b from-surface-muted/70 to-canvas"
      >
        <div className="container-page grid gap-10 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent-strong">
              <MapPinned className="h-4 w-4" aria-hidden="true" />
              {h.badge}
            </p>
            <h1 id="hero-title" className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
              {h.heroTitle}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-muted">{h.heroBody}</p>
            <div className="mt-8">
              <SearchBox cities={activeCities} locale={locale} />
            </div>
            <p className="mt-4 text-sm text-ink-muted">
              {h.browsePrompt}{' '}
              <Link href={r.explore} className="link font-medium">
                {h.browseLink}
              </Link>
            </p>
          </div>

          {featured.items.length > 0 && (
            <section aria-labelledby="featured-title">
              <h2 id="featured-title" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
                {h.featuredTitle}
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {featured.items.slice(0, 2).map((venue, index) => (
                  <li key={venue.id} className={index > 0 ? 'hidden sm:block' : undefined}>
                    <VenueCard venue={venue} locale={locale} priority={index === 0} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </section>

      <div className="container-page mt-6">
        <SampleDataNotice source={source} locale={locale} />
      </div>

      {/* Featured cities --------------------------------------------------- */}
      <section id={r.anchors.cities} aria-labelledby="cities-title" className="container-page scroll-mt-20 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="cities-title" className="text-2xl font-bold sm:text-3xl">
              {h.citiesTitle}
            </h2>
            <p className="mt-2 text-ink-muted">{h.citiesBody}</p>
          </div>
          <Link href={r.explore} className="btn btn-ghost">
            {h.seeAll} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        {activeCities.length === 0 ? (
          <p className="card mt-8 p-6 text-ink-muted">
            {h.citiesEmptyPrefix}{' '}
            <Link href={r.explore} className="link">
              {h.citiesEmptyLink}
            </Link>
            {h.citiesEmptySuffix}
          </p>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeCities.slice(0, 6).map((city) => (
              <li key={city.slug}>
                <Link
                  href={r.city(city.slug)}
                  className="card flex items-center justify-between gap-4 p-5 transition-[border-color] duration-150 hover:border-line-strong"
                >
                  <span>
                    <span className="block text-lg font-semibold">{city.name}</span>
                    <span className="text-sm text-ink-muted">{h.cityVenueCount(city.venueCount)}</span>
                  </span>
                  <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* How it works ------------------------------------------------------ */}
      <section aria-labelledby="how-title" className="border-y border-line bg-surface">
        <div className="container-page py-14">
          <h2 id="how-title" className="text-2xl font-bold sm:text-3xl">
            {h.howTitle}
          </h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {h.steps.map((step, index) => {
              const Icon = STEP_ICONS[index] ?? Route;
              return (
                <li key={step.title} className="flex gap-4">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
                    aria-hidden="true"
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-semibold">
                      <span className="sr-only">{h.stepPrefix(index + 1)}</span>
                      {step.title}
                    </h3>
                    <p className="mt-1 text-ink-muted">{step.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Trust --------------------------------------------------------------- */}
      <section aria-labelledby="trust-title" className="container-page py-14">
        <h2 id="trust-title" className="text-2xl font-bold sm:text-3xl">
          {h.trustTitle}
        </h2>
        <p className="mt-2 max-w-2xl text-ink-muted">{h.trustBody}</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {h.trust.map((item, index) => {
            const Icon = TRUST_ICONS[index] ?? ShieldCheck;
            return (
              <li key={item.title} className="card flex gap-4 p-5">
                <Icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold">{item.title}</h3>
                  <p className="mt-1 text-sm text-ink-muted">{item.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-sm text-ink-muted">
          {h.privacyPrefix}{' '}
          <Link href={r.privacy} hrefLang={locale} className="link">
            {h.privacyLink}
          </Link>
          {h.privacySuffix}
        </p>
      </section>

      {/* Waitlist ------------------------------------------------------------ */}
      <section
        id={r.anchors.earlyAccess}
        aria-labelledby="waitlist-title"
        className="scroll-mt-20 border-t border-line bg-primary-soft/60"
      >
        <div className="container-page grid gap-8 py-14 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 id="waitlist-title" className="text-2xl font-bold sm:text-3xl">
              {t.waitlist.title}
            </h2>
            <p className="mt-3 max-w-lg text-ink-muted">{t.waitlist.body}</p>
            <ul className="mt-6 space-y-2 text-sm">
              {h.waitlistPoints.map((point) => (
                <li key={point} className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {point}
                </li>
              ))}
            </ul>
          </div>
          <WaitlistForm cities={activeCities} locale={locale} />
        </div>
      </section>
    </>
  );
}
