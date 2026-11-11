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
 * Age bands shown in the UI. The API filters by a single `age`
 * (`ageMin <= age <= ageMax`), so each band maps to a representative age
 * (its midpoint). The sample-data layer applies the same rule.
 */
export const AGE_RANGES: Record<AgeRangeKey, { min: number; max: number; age: number }> = {
  '0-2': { min: 0, max: 2, age: 1 },
  '3-5': { min: 3, max: 5, age: 4 },
  '6-8': { min: 6, max: 8, age: 7 },
  '9-12': { min: 9, max: 12, age: 10 },
};

export const AGE_RANGE_KEYS = Object.keys(AGE_RANGES) as AgeRangeKey[];

/** Programmatic SEO slugs for `/[sehir]/[tur]`. `other` has no landing page. */
export const VENUE_TYPE_SEO_SLUGS: Record<Exclude<VenueType, 'other'>, string> = {
  restaurant: 'cocuk-dostu-restoranlar',
  cafe: 'cocuk-dostu-kafeler',
  park: 'parklar',
  playground: 'oyun-parklari',
  museum: 'cocuklar-icin-muzeler',
  aquapark: 'aquaparklar',
  indoor_play: 'kapali-oyun-alanlari',
  zoo: 'hayvanat-bahceleri',
  library: 'cocuk-kutuphaneleri',
};

export type SeoVenueType = keyof typeof VENUE_TYPE_SEO_SLUGS;

export const SEO_VENUE_TYPES = Object.keys(VENUE_TYPE_SEO_SLUGS) as SeoVenueType[];

export function venueTypeFromSeoSlug(slug: string): SeoVenueType | null {
  const match = SEO_VENUE_TYPES.find((type) => VENUE_TYPE_SEO_SLUGS[type] === slug);
  return match ?? null;
}

export function seoSlugForVenueType(type: VenueType): string | null {
  return type === 'other' ? null : VENUE_TYPE_SEO_SLUGS[type];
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
