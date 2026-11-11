import { describe, expect, it } from 'vitest';
import { MIN_REVIEW_COMMENT_LENGTH } from '@kidspot/shared-types';
import {
  FALLBACK_CITIES,
  FALLBACK_VENUES,
  getFallbackCities,
  getFallbackReviews,
  getFallbackVenue,
  queryFallbackVenues,
} from './fallback-data';
import { isOpenAt } from './opening-hours';

// Wednesday 11 Nov 2026, 14:00 in Istanbul (UTC+3) and 03:00 the same night.
const WED_AFTERNOON = new Date('2026-11-11T11:00:00Z');
const WED_NIGHT = new Date('2026-11-11T00:00:00Z');
// Monday 9 Nov 2026, 12:00 Istanbul — museums in the sample data are closed on Mondays.
const MON_NOON = new Date('2026-11-09T09:00:00Z');

describe('sample data integrity', () => {
  it('has about twenty venues with unique ids and slugs', () => {
    expect(FALLBACK_VENUES.length).toBeGreaterThanOrEqual(18);
    expect(new Set(FALLBACK_VENUES.map((v) => v.id)).size).toBe(FALLBACK_VENUES.length);
    expect(new Set(FALLBACK_VENUES.map((v) => v.slug)).size).toBe(FALLBACK_VENUES.length);
  });

  it('only uses URL-safe slugs and known cities', () => {
    const citySlugs = new Set(FALLBACK_CITIES.map((c) => c.slug));
    for (const venue of FALLBACK_VENUES) {
      expect(venue.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(citySlugs.has(venue.citySlug)).toBe(true);
      expect(venue.ageMin).toBeLessThanOrEqual(venue.ageMax);
    }
  });

  it('derives ratings and counts from the bundled reviews', () => {
    for (const venue of FALLBACK_VENUES) {
      const reviews = getFallbackReviews(venue.id).items;
      expect(reviews).toHaveLength(venue.reviewCount);
      const avg = reviews.reduce((sum, r) => sum + r.overallRating, 0) / reviews.length;
      expect(venue.averageRating).toBeCloseTo(avg, 1);
      for (const review of reviews) {
        expect(review.comment?.length ?? 0).toBeGreaterThanOrEqual(MIN_REVIEW_COMMENT_LENGTH);
      }
    }
  });

  it('city venue counts match the venues', () => {
    for (const city of getFallbackCities()) {
      expect(city.venueCount).toBe(FALLBACK_VENUES.filter((v) => v.citySlug === city.slug).length);
    }
  });
});

describe('queryFallbackVenues', () => {
  it('returns everything as a Paginated result sorted by rating', () => {
    const result = queryFallbackVenues({}, { limit: 100, now: WED_AFTERNOON });
    expect(result.total).toBe(FALLBACK_VENUES.length);
    expect(result.hasMore).toBe(false);
    const ratings = result.items.map((v) => v.averageRating ?? 0);
    expect([...ratings].sort((a, b) => b - a)).toEqual(ratings);
  });

  it('filters by city and venue type', () => {
    const result = queryFallbackVenues({ city: 'istanbul', venueType: 'museum' }, { now: WED_AFTERNOON });
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.every((v) => v.citySlug === 'istanbul' && v.venueType === 'museum')).toBe(true);
  });

  it('filters by age band using the same rule as the API (range overlap)', () => {
    const result = queryFallbackVenues({ age: '0-2' }, { limit: 100, now: WED_AFTERNOON });
    expect(result.items.length).toBeGreaterThan(0);
    // Overlap: ageMin <= 2 AND ageMax >= 0.
    expect(result.items.every((v) => v.ageMin <= 2 && v.ageMax >= 0)).toBe(true);
    // A 3–12 museum is not suggested for babies.
    expect(result.items.some((v) => v.ageMin >= 3)).toBe(false);
    // Every sample venue whose range touches the band is included (e.g. a 2–12 venue).
    const expected = FALLBACK_VENUES.filter((v) => v.ageMin <= 2 && v.ageMax >= 0).length;
    expect(result.total).toBe(expected);
  });

  it('includes venues that only partly overlap an age band', () => {
    const result = queryFallbackVenues({ age: '9-12' }, { limit: 100, now: WED_AFTERNOON });
    expect(result.items.every((v) => v.ageMax >= 9 && v.ageMin <= 12)).toBe(true);
    expect(result.total).toBe(FALLBACK_VENUES.filter((v) => v.ageMax >= 9 && v.ageMin <= 12).length);
  });

  it('filters by distance and sorts nearest first when a location is given', () => {
    const besiktas = { lat: 41.043, lng: 29.009 };
    const result = queryFallbackVenues({ near: besiktas }, { limit: 100, now: WED_AFTERNOON });
    expect(result.items.length).toBeGreaterThan(0);
    const distances = result.items.map((v) => v.distanceMeters ?? Infinity);
    expect(distances.every((d) => d <= 5000)).toBe(true);
    expect([...distances].sort((a, b) => a - b)).toEqual(distances);
    expect(result.items.every((v) => v.citySlug === 'istanbul')).toBe(true);
  });

  it('filters by price range', () => {
    const result = queryFallbackVenues({ priceRange: 'free' }, { limit: 100, now: WED_AFTERNOON });
    expect(result.total).toBeGreaterThan(0);
    expect(result.items.every((v) => v.priceRange === 'free')).toBe(true);
  });

  it('computes isOpenNow and supports the openNow filter', () => {
    const afternoon = queryFallbackVenues({ openNow: true }, { limit: 100, now: WED_AFTERNOON });
    expect(afternoon.total).toBeGreaterThan(0);
    expect(afternoon.items.every((v) => v.isOpenNow === true)).toBe(true);

    expect(queryFallbackVenues({ openNow: true }, { limit: 100, now: WED_NIGHT }).total).toBe(0);

    const museumsMonday = queryFallbackVenues({ venueType: 'museum', openNow: true }, { now: MON_NOON });
    expect(museumsMonday.total).toBe(0);
  });

  it('searches text case- and diacritic-insensitively', () => {
    const lower = queryFallbackVenues({ q: 'kadikoy' }, { now: WED_AFTERNOON });
    const turkish = queryFallbackVenues({ q: 'KADIKÖY' }, { now: WED_AFTERNOON });
    expect(lower.total).toBeGreaterThan(0);
    expect(turkish.items.map((v) => v.id)).toEqual(lower.items.map((v) => v.id));
  });

  it('paginates', () => {
    const page1 = queryFallbackVenues({}, { limit: 8, now: WED_AFTERNOON });
    const page3 = queryFallbackVenues({ page: 3 }, { limit: 8, now: WED_AFTERNOON });
    expect(page1.items).toHaveLength(8);
    expect(page1.hasMore).toBe(true);
    expect(page3.page).toBe(3);
    expect(page3.items).toHaveLength(FALLBACK_VENUES.length - 16);
    expect(page3.hasMore).toBe(false);
  });

  it('returns an empty page for impossible combinations', () => {
    const result = queryFallbackVenues({ city: 'bursa', venueType: 'aquapark' });
    expect(result).toMatchObject({ items: [], total: 0, hasMore: false });
  });
});

describe('getFallbackVenue', () => {
  it('finds a venue by slug or id with full detail fields', () => {
    const [first] = FALLBACK_VENUES;
    const bySlug = getFallbackVenue(first.slug, WED_AFTERNOON);
    const byId = getFallbackVenue(first.id, WED_AFTERNOON);
    expect(bySlug?.id).toBe(first.id);
    expect(byId?.slug).toBe(first.slug);
    expect(bySlug?.openingHours.length).toBeGreaterThan(0);
    expect(bySlug?.isOpenNow).toBe(isOpenAt(first.openingHours, WED_AFTERNOON));
  });

  it('returns null for unknown venues', () => {
    expect(getFallbackVenue('olmayan-mekan')).toBeNull();
    expect(getFallbackReviews('olmayan-mekan').items).toEqual([]);
  });
});

describe('isOpenAt', () => {
  it('handles slots that close after midnight', () => {
    const hours = [{ dayOfWeek: 5, opensAt: '18:00', closesAt: '02:00' }];
    // Saturday 01:00 Istanbul = Friday 22:00 UTC
    expect(isOpenAt(hours, new Date('2026-11-13T22:00:00Z'))).toBe(true);
    // Saturday 03:00 Istanbul
    expect(isOpenAt(hours, new Date('2026-11-14T00:00:00Z'))).toBe(false);
  });

  it('returns null when hours are unknown', () => {
    expect(isOpenAt([], WED_AFTERNOON)).toBeNull();
  });
});
