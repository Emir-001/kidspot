import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { createOrm, type OrmCall } from '../../../test/orm-mock';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { UsersService } from '../users/users.service';
import { MyVenuesController } from './venues.controller';
import { VenuesService } from './venues.service';

const USER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const VENUE_UUID = '3f2b8c1e-9d4a-4b6e-8f2a-1c2d3e4f5a6b';
const user: AuthenticatedUser = { id: USER_ID };

function setupService(rows: unknown[] = []) {
  const orm = createOrm((q: OrmCall) => {
    if (q.op === 'find' && q.entity === 'Venue') return rows;
  });
  const users = {} as unknown as UsersService;
  return { service: new VenuesService(orm.dataSource, users), orm };
}

describe('VenuesService.listMine', () => {
  it('yalnızca çağıranın ilanlarını durum filtresi olmadan, en yeniden eskiye ve en fazla 100 adet sorgular', async () => {
    const { service, orm } = setupService();

    await service.listMine(user);

    const call = orm.find('find', 'Venue');
    expect(call).toBeDefined();
    expect(call?.args[0]).toMatchObject({
      where: { ownerUserId: USER_ID },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 100,
    });
    expect((call?.args[0] as { where: Record<string, unknown> }).where).toEqual({ ownerUserId: USER_ID });
  });

  it('her ilanı MyVenueItem alanlarıyla ve tarihleri ISO metni olarak döndürür', async () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const updatedAt = new Date('2026-02-03T04:05:06.000Z');
    const { service } = setupService([
      {
        id: VENUE_UUID,
        slug: 'kids-club-kadikoy',
        name: 'Kids Club',
        city: 'İstanbul',
        venueType: 'playground',
        status: 'pending',
        version: 3,
        createdAt,
        updatedAt,
        ownerUserId: USER_ID,
        address: 'gizli adres',
      },
    ]);

    const result = await service.listMine(user);

    expect(result).toEqual({
      items: [
        {
          id: VENUE_UUID,
          slug: 'kids-club-kadikoy',
          name: 'Kids Club',
          city: 'İstanbul',
          venueType: 'playground',
          status: 'pending',
          version: 3,
          createdAt: '2026-01-02T03:04:05.000Z',
          updatedAt: '2026-02-03T04:05:06.000Z',
        },
      ],
    });
  });
});

describe('MyVenuesController', () => {
  it('GET users/me/venues yolunda tanımlıdır', () => {
    expect(Reflect.getMetadata('path', MyVenuesController)).toBe('users/me/venues');
  });

  it('JwtAuthGuard ile korunur', () => {
    const guards: unknown[] = Reflect.getMetadata('__guards__', MyVenuesController) ?? [];
    expect(guards).toEqual([JwtAuthGuard]);
  });

  it('list isteğini çağıranın kimliğiyle VenuesService.listMine çağrısına devreder', async () => {
    const payload = { items: [] };
    const service = { listMine: jest.fn().mockResolvedValue(payload) } as unknown as VenuesService;
    const controller = new MyVenuesController(service);

    const result = await controller.list(user);

    expect(service.listMine).toHaveBeenCalledTimes(1);
    expect(service.listMine).toHaveBeenCalledWith(user);
    expect(result).toBe(payload);
  });
});
