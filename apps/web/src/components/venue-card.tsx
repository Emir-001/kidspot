import Image from 'next/image';
import Link from 'next/link';
import { BadgeCheck, MapPin, Navigation } from 'lucide-react';
import { defaultLocale, getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { formatDistance, formatPlace } from '@/lib/format';
import type { WebVenueSummary } from '@/lib/types';
import { RatingSummary } from './rating';
import { VenuePhotoPlaceholder, VenueTypeIcon } from './venue-type-icon';

interface VenueCardProps {
  venue: WebVenueSummary;
  locale?: Locale;
  /** Heading level inside the surrounding document outline. */
  headingLevel?: 'h2' | 'h3';
  /** Show the live open/closed chip (only where data is request-fresh). */
  showOpenNow?: boolean;
  /** Load the image eagerly (first cards above the fold). */
  priority?: boolean;
}

/**
 * Whole card is clickable via a stretched link on the title, so there is a
 * single tab stop and a meaningful accessible name per card.
 */
export function VenueCard({
  venue,
  locale = defaultLocale,
  headingLevel = 'h3',
  showOpenNow = false,
  priority = false,
}: VenueCardProps) {
  const t = getDictionary(locale);
  const Heading = headingLevel;
  const place = formatPlace(venue, locale);

  return (
    <article className="card relative flex h-full flex-col overflow-hidden transition-[border-color] duration-150 hover:border-line-strong has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus">
      <div className="relative aspect-[2/1] w-full sm:aspect-[16/10]">
        {venue.photoUrl ? (
          <Image
            src={venue.photoUrl}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
            unoptimized
            priority={priority}
          />
        ) : (
          <VenuePhotoPlaceholder type={venue.venueType} className="h-full w-full" />
        )}
        {showOpenNow && venue.isOpenNow !== null && (
          <span
            className={`chip absolute left-3 top-3 border ${
              venue.isOpenNow
                ? 'border-success/30 bg-success-soft text-success'
                : 'border-line bg-surface text-ink-muted'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${venue.isOpenNow ? 'bg-success' : 'bg-ink-muted'}`}
              aria-hidden="true"
            />
            {venue.isOpenNow ? t.venue.openNow : t.venue.closedNow}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="flex items-center gap-1.5 text-sm font-medium text-ink-muted">
          <VenueTypeIcon type={venue.venueType} />
          {t.venueTypes[venue.venueType]}
        </p>
        <Heading className="text-lg font-semibold leading-snug">
          <Link
            href={routes(locale).venue(venue.slug)}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {venue.name}
          </Link>
          {venue.verified && (
            <BadgeCheck className="ml-1.5 inline h-5 w-5 align-[-3px] text-primary" aria-label={t.venue.verified} role="img" />
          )}
        </Heading>
        {(place || venue.distanceMeters !== null) && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
            {place && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                {place}
              </span>
            )}
            {venue.distanceMeters !== null && (
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t.venue.distance(formatDistance(venue.distanceMeters, locale))}
              </span>
            )}
          </p>
        )}
        <div className="mt-auto pt-1">
          <RatingSummary rating={venue.averageRating} count={venue.reviewCount} locale={locale} />
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label={t.venue.highlights}>
          <li className="chip">{t.venue.ageRange(venue.ageMin, venue.ageMax)}</li>
          <li className="chip">{t.priceRanges[venue.priceRange]}</li>
          {venue.isIndoor && <li className="chip">{t.venue.indoor}</li>}
          {venue.isOutdoor && <li className="chip">{t.venue.outdoor}</li>}
        </ul>
      </div>
    </article>
  );
}
