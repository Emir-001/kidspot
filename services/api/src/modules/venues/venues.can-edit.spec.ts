import { createOrm, type OrmCall } from '../../../test/orm-mock';
import type { UsersService } from '../users/users.service';
import { VenuesService } from './venues.service';

const VENUE_UUID = '3f2b8c1e-9d4a-4b6e-8f2a-1c2d3e4f5a6b';
const VIEWER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

/** Raw detail row as the query returns it; `can_edit` only exists for signed-in viewers. */
function detailRow(extra: Record<string, unknown> = {}) {
  return {
    id: VENUE_UUID,
    slug: 'kids-club-kadikoy',
    name: 'Kids Club',
    description: null,
    venue_type: 'playground',
    city: 'İstanbul',
    district: 'Kadıköy',
    country: 'TR',
    age_min: 2,
    age_max: 8,
    price_range: 'low',
    is_indoor: true,
    is_outdoor: false,
    verified: true,
    average_rating: '4.5',
    review_count: 3,
    status: 'published',
    address: 'Kadıköy',
    phone: null,
    website: null,
    has_parking: false,
    has_wc: true,
    has_baby_changing: true,
    is_accessible: true,
    lat: 40.99,
    lng: 29.02,
    is_open_now: false,
    version: 1,
    ...extra,
  };
}

function setup(row: Record<string, unknown>) {
  const orm = createOrm((q: OrmCall) => {
    if (q.op === 'getRawOne' && q.entity === 'Venue') return row;
  });
  const users = {} as unknown as UsersService;
  return { service: new VenuesService(orm.dataSource, users), orm };
}

/** The main venue lookup of getByIdOrSlug(). */
function detailCall(orm: ReturnType<typeof createOrm>): OrmCall {
  const call = orm.find('getRawOne', 'Venue');
  if (!call) throw new Error('detail query was not issued');
  return call;
}

describe('VenuesService.getByIdOrSlug canEdit', () => {
  it('sahip giriş yapmışsa can_edit sorgulanır ve canEdit true döner', async () => {
    const { service, orm } = setup(detailRow({ can_edit: true }));

    const venue = await service.getByIdOrSlug(VENUE_UUID, { id: VIEWER_ID });

    const { text, params } = detailCall(orm);
    expect(text).toContain('can_edit');
    expect(text).toContain('v.ownerUserId = :viewerId');
    expect(params).toMatchObject({ viewerId: VIEWER_ID });
    expect(venue.canEdit).toBe(true);
  });

  it('admin giriş yapmışsa can_edit admin rolü kontrolü içerir ve canEdit true döner', async () => {
    const { service, orm } = setup(detailRow({ can_edit: true }));

    const venue = await service.getByIdOrSlug(VENUE_UUID, { id: VIEWER_ID });

    const { text, params } = detailCall(orm);
    expect(text).toContain('a.role = :admin');
    expect(params).toMatchObject({ admin: 'admin' });
    expect(venue.canEdit).toBe(true);
  });

  it('ne sahip ne admin olan giriş yapmış kullanıcıya canEdit false döner', async () => {
    const { service } = setup(detailRow({ can_edit: false }));

    const venue = await service.getByIdOrSlug(VENUE_UUID, { id: VIEWER_ID });

    expect(venue.canEdit).toBe(false);
  });

  it('anonim istekte can_edit sorgusu eklenmez, parametreler yalnızca key ve published olur ve canEdit false döner', async () => {
    const { service, orm } = setup(detailRow());

    const venue = await service.getByIdOrSlug(VENUE_UUID);

    const { text, params } = detailCall(orm);
    expect(text).not.toContain('can_edit');
    expect(params).toEqual({ key: VENUE_UUID, published: 'published' });
    expect(venue.canEdit).toBe(false);
  });
});
