import type { Locale } from '@/i18n/config';
import type { AgeRangeKey, PriceRange, VenueType } from './types';

export const VENUE_TYPES: readonly VenueType[] = [
  'restaurant',
  'cafe',
  'park',
  'playground',
  'museum',
  'aquapark',
  'indoor_play',
  'zoo',
  'library',
  'other',
];

export const PRICE_RANGES: readonly PriceRange[] = ['free', 'low', 'medium', 'high'];

/**
 * Age bands shown in the UI. The API filters by range overlap
 * (`ageFrom`/`ageTo`: `ageMin <= ageTo AND ageMax >= ageFrom`); the sample-data
 * layer applies the same rule (`ageRangeOverlaps`). `age` is the band's
 * representative age, only sent to older API builds that lack `ageFrom`/`ageTo`.
 */
export const AGE_RANGES: Record<AgeRangeKey, { min: number; max: number; age: number }> = {
  '0-2': { min: 0, max: 2, age: 1 },
  '3-5': { min: 3, max: 5, age: 4 },
  '6-8': { min: 6, max: 8, age: 7 },
  '9-12': { min: 9, max: 12, age: 10 },
};

export const AGE_RANGE_KEYS = Object.keys(AGE_RANGES) as AgeRangeKey[];

/** True when a venue's age range shares at least one year with the band. */
export function ageRangeOverlaps(key: AgeRangeKey, venue: { ageMin: number; ageMax: number }): boolean {
  const { min, max } = AGE_RANGES[key];
  return venue.ageMin <= max && venue.ageMax >= min;
}

/** Programmatic SEO slugs for city+type pages. `other` has no landing page. */
const SEO_SLUGS: Record<Locale, Record<Exclude<VenueType, 'other'>, string>> = {
  tr: {
    restaurant: 'cocuk-dostu-restoranlar',
    cafe: 'cocuk-dostu-kafeler',
    park: 'parklar',
    playground: 'oyun-parklari',
    museum: 'cocuklar-icin-muzeler',
    aquapark: 'aquaparklar',
    indoor_play: 'kapali-oyun-alanlari',
    zoo: 'hayvanat-bahceleri',
    library: 'cocuk-kutuphaneleri',
  },
  en: {
    restaurant: 'kid-friendly-restaurants',
    cafe: 'kid-friendly-cafes',
    park: 'parks',
    playground: 'playgrounds',
    museum: 'museums-for-kids',
    aquapark: 'water-parks',
    indoor_play: 'indoor-play-areas',
    zoo: 'zoos-and-farms',
    library: 'childrens-libraries',
  },
};

/** Turkish slugs (kept as a named export for existing callers). */
export const VENUE_TYPE_SEO_SLUGS = SEO_SLUGS.tr;

export type SeoVenueType = keyof typeof VENUE_TYPE_SEO_SLUGS;

export const SEO_VENUE_TYPES = Object.keys(VENUE_TYPE_SEO_SLUGS) as SeoVenueType[];

export function venueTypeFromSeoSlug(slug: string, locale: Locale = 'tr'): SeoVenueType | null {
  const match = SEO_VENUE_TYPES.find((type) => SEO_SLUGS[locale][type] === slug);
  return match ?? null;
}

export function seoSlugForVenueType(type: VenueType, locale: Locale = 'tr'): string | null {
  return type === 'other' ? null : SEO_SLUGS[locale][type];
}

/** schema.org type per venue type (LocalBusiness or a LocalBusiness subtype). */
export const SCHEMA_ORG_TYPES: Record<VenueType, string> = {
  restaurant: 'Restaurant',
  cafe: 'CafeOrCoffeeShop',
  park: 'LocalBusiness',
  playground: 'LocalBusiness',
  museum: 'LocalBusiness',
  aquapark: 'AmusementPark',
  indoor_play: 'EntertainmentBusiness',
  zoo: 'LocalBusiness',
  library: 'Library',
  other: 'LocalBusiness',
};

export const PRICE_SYMBOLS: Record<PriceRange, string> = {
  free: 'Ücretsiz',
  low: '₺',
  medium: '₺₺',
  high: '₺₺₺',
};
