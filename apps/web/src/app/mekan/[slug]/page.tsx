import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Accessibility,
  BadgeCheck,
  Baby,
  Check,
  CircleParking,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  Toilet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { JsonLd } from '@/components/json-ld';
import { OpenNowBadge } from '@/components/open-now-badge';
import { RatingSummary, Stars } from '@/components/rating';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { VenueCard } from '@/components/venue-card';
import { VenueMiniMap } from '@/components/venue-mini-map';
import { VenuePhotoPlaceholder, VenueTypeIcon } from '@/components/venue-type-icon';
import { getDictionary } from '@/i18n';
import { REVALIDATE_SECONDS } from '@/lib/config';
import { getVenue, getVenueList, getVenueReviews } from '@/lib/data';
import { FALLBACK_VENUES } from '@/lib/fallback-data';
import { formatDate, formatRating } from '@/lib/format';
import { hoursByDay } from '@/lib/opening-hours';
import { categoryRatingsFromReviews, hasAnyCategoryRating } from '@/lib/ratings';
import { pageMetadata, venueJsonLd } from '@/lib/seo';
import type { CategoryRatings, WebVenueDetail } from '@/lib/types';
import { seoSlugForVenueType } from '@/lib/venue-meta';

export const revalidate = 3600;

type Params = Promise<{ slug: string }>;

const t = getDictionary();

export function generateStaticParams() {
  return FALLBACK_VENUES.map((venue) => ({ slug: venue.slug }));
}

function metaDescription(venue: WebVenueDetail): string {
  if (venue.description && venue.description.length >= 80) {
    return venue.description.length > 158 ? `${venue.description.slice(0, 155).trimEnd()}…` : venue.description;
  }
  const where = [venue.district, venue.city].filter(Boolean).join(', ');
  return `${venue.name} (${where}): ${t.venueTypes[venue.venueType].toLocaleLowerCase('tr-TR')}, ${t.venue.ageRange(venue.ageMin, venue.ageMax)}, ${t.priceRanges[venue.priceRange].toLocaleLowerCase('tr-TR')}. Çalışma saatleri, olanaklar ve ebeveyn yorumları.`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const { data: venue, source } = await getVenue(slug);
  if (!venue) return { title: t.venue.notFoundTitle, robots: { index: false } };
  return pageMetadata({
    title: `${venue.name} — ${venue.district ?? venue.city}`,
    description: metaDescription(venue),
    path: `/mekan/${venue.slug}`,
    noindex: source === 'fallback',
  });
}

const AMENITIES: { key: keyof typeof t.venue.amenities; icon: LucideIcon }[] = [
  { key: 'hasWc', icon: Toilet },
  { key: 'hasBabyChanging', icon: Baby },
  { key: 'hasParking', icon: CircleParking },
  { key: 'isAccessible', icon: Accessibility },
];

function CategoryRatingRows({ ratings }: { ratings: CategoryRatings }) {
  const rows = (['cleanliness', 'fun', 'safety'] as const).filter((key) => ratings[key] !== null);
  return (
    <dl className="space-y-3">
      {rows.map((key) => {
        const value = ratings[key] as number;
        return (
          <div key={key} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
            <dt className="text-sm font-medium">{t.venue.categories[key]}</dt>
            <div className="h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
              <div className="h-full rounded-full bg-primary" style={{ width: `${(value / 5) * 100}%` }} />
            </div>
            <dd className="text-sm font-semibold tabular-nums">
              {formatRating(value)}
              <span className="sr-only"> / 5</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default async function VenuePage({ params }: { params: Params }) {
  const { slug } = await params;
  const { data: venue, source } = await getVenue(slug);
  if (!venue) notFound();

  const [{ data: reviews }, { data: nearby }] = await Promise.all([
    getVenueReviews(venue, source),
    getVenueList(
      { city: venue.citySlug },
      { limit: 4, fallbackOnly: source === 'fallback', revalidate: REVALIDATE_SECONDS },
    ),
  ]);

  const categoryRatings = hasAnyCategoryRating(venue.categoryRatings)
    ? venue.categoryRatings
    : categoryRatingsFromReviews(reviews?.items ?? []);
  const similar = nearby.items.filter((v) => v.id !== venue.id).slice(0, 3);
  const typeSlug = seoSlugForVenueType(venue.venueType);
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}`;
  const days = hoursByDay(venue.openingHours);

  return (
    <article className="container-page py-8 sm:py-10">
      <JsonLd data={venueJsonLd(venue, reviews?.items ?? [])} />
      <Breadcrumbs
        items={[
          { name: t.common.home, path: '/' },
          { name: venue.city, path: `/${venue.citySlug}` },
          ...(typeSlug
            ? [{ name: t.venueTypes[venue.venueType], path: `/${venue.citySlug}/${typeSlug}` }]
            : []),
          { name: venue.name, path: `/mekan/${venue.slug}` },
        ]}
      />

      {/* Header ----------------------------------------------------------- */}
      <header className="mt-5">
        <p className="flex items-center gap-1.5 text-sm font-medium text-ink-muted">
          <VenueTypeIcon type={venue.venueType} />
          {t.venueTypes[venue.venueType]}
          <span aria-hidden="true">·</span>
          {[venue.district, venue.city].filter(Boolean).join(', ')}
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{venue.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <RatingSummary rating={venue.averageRating} count={venue.reviewCount} size="lg" />
          {venue.verified && (
            <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
              <BadgeCheck className="h-5 w-5" aria-hidden="true" />
              {t.venue.verified}
            </span>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <OpenNowBadge hours={venue.openingHours} />
          <ul className="flex flex-wrap gap-2" aria-label={t.venue.highlights}>
          <li className="chip">{t.venue.ageRange(venue.ageMin, venue.ageMax)}</li>
          <li className="chip">{t.priceRanges[venue.priceRange]}</li>
          {venue.isIndoor && <li className="chip">{t.venue.indoor}</li>}
          {venue.isOutdoor && <li className="chip">{t.venue.outdoor}</li>}
          </ul>
        </div>
      </header>

      <div className="mt-5 empty:hidden">
        <SampleDataNotice source={source} />
      </div>

      {/* Photos ----------------------------------------------------------- */}
      <section aria-labelledby="photos-title" className="mt-6">
        <h2 id="photos-title" className="sr-only">
          {t.venue.photos}
        </h2>
        {venue.photos.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:grid-rows-2">
            {venue.photos.slice(0, 5).map((photo, index) => (
              <li
                key={photo.id}
                className={`relative overflow-hidden rounded-xl ${index === 0 ? 'col-span-2 row-span-2 aspect-[4/3]' : 'aspect-[4/3]'}`}
              >
                <Image
                  src={photo.url}
                  alt={t.venue.photoAlt(venue.name, index + 1)}
                  fill
                  sizes={index === 0 ? '(min-width: 640px) 50vw, 100vw' : '(min-width: 640px) 25vw, 50vw'}
                  className="object-cover"
                  priority={index === 0}
                  unoptimized
                />
              </li>
            ))}
          </ul>
        ) : (
          <figure>
            <VenuePhotoPlaceholder type={venue.venueType} className="aspect-[21/9] w-full rounded-2xl" />
            <figcaption className="mt-2 text-sm text-ink-muted">{t.venue.noPhotos}</figcaption>
          </figure>
        )}
      </section>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-10">
          {venue.description && (
            <section aria-labelledby="about-title">
              <h2 id="about-title" className="text-xl font-semibold">
                {t.venue.about}
              </h2>
              <p className="mt-3 text-ink">{venue.description}</p>
            </section>
          )}

          <section aria-labelledby="amenities-title">
            <h2 id="amenities-title" className="text-xl font-semibold">
              {t.venue.features}
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {AMENITIES.map(({ key, icon: Icon }) => {
                const available = venue[key];
                return (
                  <li
                    key={key}
                    className={`flex items-center gap-3 rounded-xl border p-3 ${available ? 'border-line bg-surface' : 'border-dashed border-line bg-transparent text-ink-muted'}`}
                  >
                    <Icon className={`h-5 w-5 shrink-0 ${available ? 'text-primary' : ''}`} aria-hidden="true" />
                    <span className="flex-1 text-sm font-medium">{t.venue.amenities[key]}</span>
                    <span className="inline-flex items-center gap-1 text-sm">
                      {available ? (
                        <Check className="h-4 w-4 text-success" aria-hidden="true" />
                      ) : (
                        <X className="h-4 w-4" aria-hidden="true" />
                      )}
                      {available ? t.venue.available : t.venue.unavailable}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="ratings-title">
            <h2 id="ratings-title" className="text-xl font-semibold">
              {t.venue.categoryRatings}
            </h2>
            <div className="card mt-4 p-5">
              {hasAnyCategoryRating(categoryRatings) ? (
                <CategoryRatingRows ratings={categoryRatings} />
              ) : (
                <p className="text-sm text-ink-muted">{t.venue.categoryRatingsEmpty}</p>
              )}
            </div>
          </section>

          <section aria-labelledby="reviews-title">
            <h2 id="reviews-title" className="text-xl font-semibold">
              {t.venue.reviews}
              {reviews && reviews.total > 0 && (
                <span className="ml-2 text-base font-normal text-ink-muted">({reviews.total})</span>
              )}
            </h2>
            {reviews === null ? (
              <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
                {t.venue.reviewsError}
              </p>
            ) : reviews.items.length === 0 ? (
              <div className="card mt-4 flex items-start gap-3 p-5">
                <MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
                <p className="text-sm text-ink-muted">{t.venue.reviewsEmpty}</p>
              </div>
            ) : (
              <ul className="mt-4 space-y-4">
                {reviews.items.map((review) => (
                  <li key={review.id}>
                    <article className="card p-5" aria-label={review.authorName ?? t.venue.anonymousParent}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">{review.authorName ?? t.venue.anonymousParent}</p>
                        <time dateTime={review.createdAt} className="text-sm text-ink-muted">
                          {formatDate(review.createdAt)}
                        </time>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <Stars value={review.overallRating} />
                        <span className="sr-only">{t.venue.ratingOutOf(formatRating(review.overallRating))}</span>
                      </div>
                      {review.comment && <p className="mt-3">{review.comment}</p>}
                      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
                        {review.visitDate && <span>{t.venue.visitDate(formatDate(review.visitDate))}</span>}
                        {review.helpfulCount > 0 && <span>{t.venue.helpful(review.helpfulCount)}</span>}
                      </p>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Sidebar ---------------------------------------------------------- */}
        <aside className="space-y-6" aria-label={t.venue.contact}>
          <section aria-labelledby="hours-title" className="card p-5">
            <h2 id="hours-title" className="text-lg font-semibold">
              {t.venue.hours}
            </h2>
            {venue.openingHours.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">{t.venue.hoursUnknown}</p>
            ) : (
              <table className="mt-3 w-full text-sm">
                <caption className="sr-only">{t.venue.hours}</caption>
                <tbody>
                  {days.map(({ dayOfWeek, slots }) => (
                    <tr key={dayOfWeek} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 text-left font-medium">
                        {t.days[dayOfWeek]}
                      </th>
                      <td className="py-2 text-right tabular-nums">
                        {slots.length === 0 ? (
                          <span className="text-ink-muted">{t.venue.closed}</span>
                        ) : (
                          slots.map((s) => `${s.opensAt}–${s.closesAt}`).join(', ')
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section aria-labelledby="contact-title" className="card space-y-4 p-5">
            <h2 id="contact-title" className="text-lg font-semibold">
              {t.venue.contact}
            </h2>
            <p className="flex gap-3 text-sm">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span>
                <span className="sr-only">{t.venue.address}: </span>
                {venue.address}
              </span>
            </p>
            {venue.phone && (
              <p className="flex gap-3 text-sm">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                <a href={`tel:${venue.phone.replace(/\s+/g, '')}`} className="link">
                  <span className="sr-only">{t.venue.phone}: </span>
                  {venue.phone}
                </a>
              </p>
            )}
            {venue.website && (
              <p className="flex gap-3 text-sm">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                <a href={venue.website} className="link break-all" target="_blank" rel="noopener noreferrer nofollow">
                  {t.venue.website}
                  <span className="sr-only"> {t.common.externalLinkHint}</span>
                  <ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </p>
            )}
            <VenueMiniMap
              venue={{ id: venue.id, slug: venue.slug, name: venue.name, lat: venue.lat, lng: venue.lng, subtitle: venue.address }}
            />
            <a href={directionsUrl} className="btn btn-secondary w-full" target="_blank" rel="noopener noreferrer">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              {t.map.directions}
              <span className="sr-only"> {t.common.externalLinkHint}</span>
            </a>
          </section>
        </aside>
      </div>

      {similar.length > 0 && (
        <section aria-labelledby="similar-title" className="mt-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="similar-title" className="text-xl font-semibold">
              {t.venue.similar}
            </h2>
            <Link href={`/${venue.citySlug}`} className="btn btn-ghost">
              {t.explore.titleInCity(venue.city)}
            </Link>
          </div>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((v) => (
              <li key={v.id}>
                <VenueCard venue={v} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
