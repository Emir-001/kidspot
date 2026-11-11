import { describe, expect, it } from 'vitest';
import {
  exploreHref,
  filtersToApiParams,
  filtersToQueryString,
  hasActiveFilters,
  parseFilters,
  type VenueFilters,
} from './filters';

describe('parseFilters', () => {
  it('reads Turkish URL keys into typed filters', () => {
    const filters = parseFilters(
      new URLSearchParams('sehir=istanbul&tur=museum&yas=3-5&acik=1&fiyat=free&q=kadıköy&sayfa=2'),
    );
    expect(filters).toEqual<VenueFilters>({
      city: 'istanbul',
      venueType: 'museum',
      age: '3-5',
      openNow: true,
      priceRange: 'free',
      q: 'kadıköy',
      page: 2,
    });
  });

  it('accepts Next.js searchParams records (including repeated keys)', () => {
    expect(parseFilters({ sehir: ['ankara', 'izmir'], tur: 'park', yas: undefined })).toEqual({
      city: 'ankara',
      venueType: 'park',
    });
  });

  it('drops unknown, malformed and empty values', () => {
    const filters = parseFilters(
      new URLSearchParams('sehir=../etc&tur=casino&yas=4-7&acik=yes&fiyat=cheap&q=%20%20&sayfa=-3'),
    );
    expect(filters).toEqual({});
  });

  it('treats page 1 as the default page', () => {
    expect(parseFilters(new URLSearchParams('sayfa=1'))).toEqual({});
  });

  it('reads form data the same way (radio "all" option is an empty string)', () => {
    const form = new FormData();
    form.set('sehir', 'izmir');
    form.set('yas', '');
    form.set('acik', '1');
    expect(parseFilters(form)).toEqual({ city: 'izmir', openNow: true });
  });
});

describe('filtersToQueryString', () => {
  it('serialises in a stable order and omits defaults', () => {
    expect(
      filtersToQueryString({ priceRange: 'low', city: 'bursa', openNow: true, age: '0-2', page: 1 }),
    ).toBe('sehir=bursa&yas=0-2&acik=1&fiyat=low');
  });

  it('round-trips through parseFilters', () => {
    const original: VenueFilters = {
      city: 'antalya',
      venueType: 'aquapark',
      age: '9-12',
      openNow: true,
      priceRange: 'high',
      q: 'su parkı',
      page: 3,
    };
    expect(parseFilters(new URLSearchParams(filtersToQueryString(original)))).toEqual(original);
  });

  it('builds /kesfet links', () => {
    expect(exploreHref()).toBe('/kesfet');
    expect(exploreHref({ city: 'istanbul', venueType: 'cafe' })).toBe('/kesfet?sehir=istanbul&tur=cafe');
  });
});

describe('filtersToApiParams', () => {
  it('maps filters to the backend contract', () => {
    const params = filtersToApiParams(
      { city: 'istanbul', venueType: 'museum', age: '3-5', openNow: true, priceRange: 'free', q: 'bilim', page: 2 },
      24,
    );
    expect(Object.fromEntries(params)).toEqual({
      city: 'istanbul',
      venueType: 'museum',
      age: '4',
      openNow: 'true',
      priceRange: 'free',
      q: 'bilim',
      page: '2',
      limit: '24',
    });
  });

  it('always sends page and limit, nothing else, for empty filters', () => {
    expect(filtersToApiParams({}, 10).toString()).toBe('page=1&limit=10');
  });
});

describe('hasActiveFilters', () => {
  it('ignores pagination', () => {
    expect(hasActiveFilters({ page: 4 })).toBe(false);
    expect(hasActiveFilters({ openNow: true })).toBe(true);
  });
});
