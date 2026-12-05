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
  /**
   * Below `md`, lay the card out as a compact row (thumbnail left, details
   * right) so a long result list stays scannable on a phone.
   */
  compactOnMobile?: boolean;
}

function OpenNowChip({ isOpen, label, className = '' }: { isOpen: boolean; label: string; className?: string }) {
  return (
    <span
      className={`chip border ${
        isOpen ? 'border-success/30 bg-success-soft text-success' : 'border-line bg-surface text-ink-muted'
      } ${className}`}
    >
      <span className={`h-2 w-2 rounded-full ${isOpen ? 'bg-success' : 'bg-ink-muted'}`} aria-hidden="true" />
      {label}
    </span>
  );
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
  compactOnMobile = false,
}: VenueCardProps) {
  const t = getDictionary(locale);
  const Heading = headingLevel;
  const place = formatPlace(venue, locale);
  const c = compactOnMobile;
  const openLabel = venue.isOpenNow ? t.venue.openNow : t.venue.closedNow;
  const showChip = showOpenNow && venue.isOpenNow !== null;

  return (
    <article
      className={`card relative flex h-full overflow-hidden transition-[border-color] duration-150 hover:border-line-strong active:border-line-strong has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus ${
        c ? 'flex-row md:flex-col' : 'flex-col'
      }`}
    >
      <div
        className={`relative ${
          c
            ? 'w-28 shrink-0 self-stretch min-[400px]:w-32 md:aspect-[16/10] md:w-full md:self-auto'
            : 'aspect-[2/1] w-full sm:aspect-[16/10]'
        }`}
      >
        {venue.photoUrl ? (
          <Image
            src={venue.photoUrl}
            alt=""
            fill
            sizes={
              c
                ? '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 128px'
                : '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'
            }
            className="object-cover"
            priority={priority}
          />
        ) : (
          <VenuePhotoPlaceholder type={venue.venueType} className="h-full w-full" />
        )}
        {showChip && (
          <OpenNowChip
            isOpen={Boolean(venue.isOpenNow)}
            label={openLabel}
            className={`absolute left-3 top-3 ${c ? 'max-md:hidden' : ''}`}
          />
        )}
      </div>

      <div className={`flex min-w-0 flex-1 flex-col ${c ? 'gap-1 p-3 md:gap-2 md:p-4' : 'gap-2 p-4'}`}>
        <p className="flex items-center gap-1.5 text-sm font-medium text-ink-muted">
          <VenueTypeIcon type={venue.venueType} />
          <span className="truncate">{t.venueTypes[venue.venueType]}</span>
        </p>
        <Heading className={`font-semibold leading-snug ${c ? 'text-base md:text-lg' : 'text-lg'}`}>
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
              <span className={`inline-flex min-w-0 items-center gap-1.5 ${c ? 'max-md:max-w-full' : ''}`}>
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={c ? 'max-md:truncate' : undefined}>{place}</span>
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
        <div className={`mt-auto ${c ? 'md:pt-1' : 'pt-1'}`}>
          <RatingSummary rating={venue.averageRating} count={venue.reviewCount} locale={locale} />
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label={t.venue.highlights}>
          {showChip && c && (
            <li className="md:hidden">
              <OpenNowChip isOpen={Boolean(venue.isOpenNow)} label={openLabel} />
            </li>
          )}
          <li className="chip">{t.venue.ageRange(venue.ageMin, venue.ageMax)}</li>
          <li className="chip">{t.priceRanges[venue.priceRange]}</li>
          {venue.isIndoor && <li className={`chip ${c ? 'max-md:hidden' : ''}`}>{t.venue.indoor}</li>}
          {venue.isOutdoor && <li className={`chip ${c ? 'max-md:hidden' : ''}`}>{t.venue.outdoor}</li>}
        </ul>
      </div>
    </article>
  );
}
