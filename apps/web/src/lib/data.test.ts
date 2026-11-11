import { afterEach, describe, expect, it, vi } from 'vitest';
import { getVenue, getVenueList } from './data';
import { FALLBACK_VENUES } from './fallback-data';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('data layer fallback', () => {
  it('uses sample data when the API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const { data, source } = await getVenueList({ city: 'izmir' });
    expect(source).toBe('fallback');
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.every((v) => v.citySlug === 'izmir')).toBe(true);
  });

  it('uses sample data when the API answers with a server error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('oops', { status: 500 })));
    expect((await getVenueList({})).source).toBe('fallback');
  });

  it('normalises API data and fills web-only fields', async () => {
    const payload = {
      items: [
        {
          id: 'v1',
          slug: 'api-mekan',
          name: 'API Mekanı',
          venueType: 'cafe',
          city: 'Istanbul',
          country: 'TR',
          ageMin: 0,
          ageMax: 6,
          priceRange: 'low',
          isIndoor: true,
          isOutdoor: false,
          lat: 41,
          lng: 29,
          distanceMeters: null,
          averageRating: 4.5,
          reviewCount: 2,
          isOpenNow: true,
          photoUrl: null,
          verified: true,
        },
      ],
      page: 1,
      limit: 24,
      total: 1,
      hasMore: false,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(payload)));
    const { data, source } = await getVenueList({ city: 'istanbul' });
    expect(source).toBe('api');
    expect(data.items[0]).toMatchObject({ slug: 'api-mekan', citySlug: 'istanbul', district: null });
  });

  it('retries with the legacy single age when the API rejects ageFrom/ageTo', async () => {
    const empty = { items: [], page: 1, limit: 24, total: 0, hasMore: false };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { statusCode: 400, message: ['property ageFrom should not exist', 'property ageTo should not exist'] },
          { status: 400 },
        ),
      )
      .mockResolvedValueOnce(Response.json(empty));
    vi.stubGlobal('fetch', fetchMock);
    const { source } = await getVenueList({ age: '3-5' });
    expect(source).toBe('api');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = new URL(fetchMock.mock.calls[0][0] as string);
    const second = new URL(fetchMock.mock.calls[1][0] as string);
    expect(first.searchParams.get('ageFrom')).toBe('3');
    expect(first.searchParams.get('ageTo')).toBe('5');
    expect(second.searchParams.get('age')).toBe('4');
    expect(second.searchParams.has('ageFrom')).toBe(false);
  });

  it('falls back to a sample venue when the API does not know the slug', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));
    const sample = FALLBACK_VENUES[0];
    const { data, source } = await getVenue(sample.slug);
    expect(source).toBe('fallback');
    expect(data?.id).toBe(sample.id);
  });
});
