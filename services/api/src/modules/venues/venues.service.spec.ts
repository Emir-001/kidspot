import { BadRequestException, HttpException, NotFoundException, ValidationPipe } from '@nestjs/common';
import type { DatabaseService } from '../../database/database.service';
import type { UsersService } from '../users/users.service';
import { ListVenuesDto } from './dto/list-venues.dto';
import { VenuesService } from './venues.service';

const VENUE_UUID = '3f2b8c1e-9d4a-4b6e-8f2a-1c2d3e4f5a6b';

/** Same pipe configuration as main.ts, so DTO transforms run exactly as in production. */
const queryPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

async function parseListQuery(raw: Record<string, unknown>): Promise<ListVenuesDto> {
  return (await queryPipe.transform(raw, { type: 'query', metatype: ListVenuesDto })) as ListVenuesDto;
}

async function captureRejection(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('Expected the promise to reject');
}

function setup(query: jest.Mock = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 })) {
  const db = { query } as unknown as DatabaseService;
  const users = {} as unknown as UsersService;
  return { service: new VenuesService(db, users), query };
}

/** Finds the SQL issued for the COUNT(*) branch of list(). */
function countCall(query: jest.Mock): [string, unknown[]] {
  const call = query.mock.calls.find(([sql]) => String(sql).includes('count(*)'));
  if (!call) throw new Error('count query was not issued');
  return call as [string, unknown[]];
}

describe('VenuesService.getByIdOrSlug', () => {
  it('UUID ile ilanı id üzerinden arar', async () => {
    const { service, query } = setup();

    await expect(service.getByIdOrSlug(VENUE_UUID)).rejects.toBeInstanceOf(NotFoundException);

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('v.id = $1');
    expect(params).toEqual([VENUE_UUID]);
  });

  it('büyük harfli UUID girdisini küçük harfe çevirip aratır', async () => {
    const { service, query } = setup();

    await expect(service.getByIdOrSlug(VENUE_UUID.toUpperCase())).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(query.mock.calls[0][1]).toEqual([VENUE_UUID]);
  });

  it('slug ile ilanı slug kolonundan arar', async () => {
    const { service, query } = setup();

    await expect(service.getByIdOrSlug('kids-club-kadikoy')).rejects.toBeInstanceOf(NotFoundException);

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('v.slug = $1');
    expect(params).toEqual(['kids-club-kadikoy']);
  });

  it.each([
    ['büyük harf ve boşluk içeren', 'Bad Slug!'],
    ['tire ile başlayan', '-kids-club'],
    ['ardışık tire içeren', 'kids--club'],
    ['boş string', ''],
    ['noktalama içeren', 'kids.club'],
  ])('%s geçersiz girdiyi 400 ile reddeder ve veritabanına gitmez', async (_label, input) => {
    const { service, query } = setup();

    const error = await captureRejection(service.getByIdOrSlug(input));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getStatus()).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('160 karakteri aşan slug için 400 döner', async () => {
    const { service, query } = setup();
    const tooLong = 'a'.repeat(161);

    const error = await captureRejection(service.getByIdOrSlug(tooLong));

    expect(error.getStatus()).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('veritabanında bulunamayan geçerli bir slug için 404 döner', async () => {
    const { service } = setup();

    const error = await captureRejection(service.getByIdOrSlug('olmayan-yer'));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getStatus()).toBe(404);
  });

  it('bulunan ilanı camelCase alanlarla ve ilk onaylı fotoğrafın URL ile döndürür', async () => {
    const { service } = setup(
      jest.fn().mockResolvedValue({
        rowCount: 1,
        rows: [
          {
            id: VENUE_UUID,
            slug: 'kids-club-kadikoy',
            name: 'Kids Club',
            description: null,
            venue_type: 'playground',
            city: 'Istanbul',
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
            photos: [{ id: 'p1', url: 'https://cdn.example/p1.jpg', sortOrder: 0 }],
            opening_hours: null,
          },
        ],
      }),
    );

    const venue = await service.getByIdOrSlug(VENUE_UUID);

    expect(venue).toMatchObject({
      id: VENUE_UUID,
      slug: 'kids-club-kadikoy',
      venueType: 'playground',
      ageMin: 2,
      ageMax: 8,
      averageRating: 4.5,
      isOpenNow: false,
      photoUrl: 'https://cdn.example/p1.jpg',
      openingHours: [],
    });
  });
});

describe('VenuesService.list', () => {
  it('city slug parametresini şehir karşılaştırmasında bağlı değer olarak kullanır', async () => {
    const { service, query } = setup();
    const dto = await parseListQuery({ city: 'istanbul' });

    await service.list(dto);

    const [sql, params] = countCall(query);
    expect(sql).toContain('kidspot_slugify(v.city) = kidspot_slugify($');
    expect(params).toContain('istanbul');
  });

  it('city parametresi yoksa şehir koşulu eklemez', async () => {
    const { service, query } = setup();
    const dto = await parseListQuery({});

    await service.list(dto);

    const [sql, params] = countCall(query);
    expect(sql).not.toContain('kidspot_slugify(v.city)');
    expect(params).toEqual([]);
  });

  it('openNow=false query parametresi açık-şimdi filtresi uygulamaz', async () => {
    const { service, query } = setup();
    const dto = await parseListQuery({ openNow: 'false' });
    expect(dto.openNow).toBe(false);

    await service.list(dto);

    const [sql] = countCall(query);
    expect(sql).not.toContain('venue_hours');
  });

  it('openNow=true query parametresi açık-şimdi filtresini uygular', async () => {
    const { service, query } = setup();
    const dto = await parseListQuery({ openNow: 'true' });

    await service.list(dto);

    const [sql] = countCall(query);
    expect(sql).toContain('venue_hours');
  });

  it('lat verilip lng verilmezse 400 döner', async () => {
    const { service, query } = setup();
    const dto = await parseListQuery({ lat: '41.0' });

    const error = await captureRejection(service.list(dto));

    expect(error.getStatus()).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it('toplam sayıyı ve sayfa bilgisini döndürür', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ total: 42 }], rowCount: 1 });
    const { service } = setup(query);
    const dto = await parseListQuery({ page: '2', limit: '10' });

    const result = await service.list(dto);

    expect(result).toMatchObject({ page: 2, limit: 10, total: 42, hasMore: true, items: [] });
  });
});

describe('VenuesService.listCities', () => {
  it('şehir satırlarını camelCase alanlara ve sıralamayı koruyarak eşler', async () => {
    const { service } = setup(
      jest.fn().mockResolvedValue({
        rowCount: 2,
        rows: [
          { city: 'Istanbul', country: 'TR', slug: 'istanbul', venue_count: 12 },
          { city: 'Ankara', country: 'TR', slug: 'ankara', venue_count: 3 },
        ],
      }),
    );

    await expect(service.listCities()).resolves.toEqual([
      { city: 'Istanbul', country: 'TR', slug: 'istanbul', venueCount: 12 },
      { city: 'Ankara', country: 'TR', slug: 'ankara', venueCount: 3 },
    ]);
  });

  it('yayında ilan yoksa boş liste döner', async () => {
    const { service } = setup(jest.fn().mockResolvedValue({ rowCount: 0, rows: [] }));

    await expect(service.listCities()).resolves.toEqual([]);
  });
});
