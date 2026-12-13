import { BadRequestException, HttpException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { createOrm, type OrmCall, type OrmHandler } from '../../../test/orm-mock';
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

function setup(handler: OrmHandler = () => undefined) {
  const orm = createOrm(handler);
  const users = {} as unknown as UsersService;
  return { service: new VenuesService(orm.dataSource, users), orm };
}

/** The COUNT branch of list(). */
function countCall(orm: ReturnType<typeof setup>['orm']): OrmCall {
  const call = orm.find('getCount', 'Venue');
  if (!call) throw new Error('count query was not issued');
  return call;
}

/** The item branch of list(). */
function listCall(orm: ReturnType<typeof setup>['orm']): OrmCall {
  const call = orm.find('getRawMany', 'Venue');
  if (!call) throw new Error('list query was not issued');
  return call;
}

/** `[method, ...args]` of the ORDER BY calls of a builder chain. */
const orderBy = (call: OrmCall) =>
  call.chain.filter((c) => c.method === 'orderBy' || c.method === 'addOrderBy').map((c) => c.args);

/** The main venue lookup of getByIdOrSlug(). */
const detailCall = (orm: ReturnType<typeof setup>['orm']) => orm.find('getRawOne', 'Venue') as OrmCall;

describe('VenuesService.getByIdOrSlug görünürlük', () => {
  const OWNER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

  it('anonim istek yalnızca published ilanı sorgular (pending/draft sızmaz)', async () => {
    const { service, orm } = setup();

    await expect(service.getByIdOrSlug('kids-club-kadikoy')).rejects.toBeInstanceOf(NotFoundException);

    const { text, params } = detailCall(orm);
    expect(text).toContain('v.status = :published');
    expect(text).not.toContain('hiddenStatuses');
    expect(params).toEqual({ key: 'kids-club-kadikoy', published: 'published' });
  });

  it('giriş yapmış kullanıcı için pending/draft yalnızca sahibine veya admine açılır', async () => {
    const { service, orm } = setup();

    await expect(
      service.getByIdOrSlug('kids-club-kadikoy', { id: OWNER_ID }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const { text, params } = detailCall(orm);
    expect(text).toContain('v.status = :published');
    expect(text).toContain('v.status IN (:...hiddenStatuses)');
    expect(text).toContain('v.ownerUserId = :viewerId');
    expect(text).toContain('a.role = :admin');
    expect(params).toMatchObject({
      key: 'kids-club-kadikoy',
      viewerId: OWNER_ID,
      hiddenStatuses: ['pending', 'draft'],
      admin: 'admin',
    });
  });

  it('UUID olmayan kullanıcı kimliği anonim sayılır', async () => {
    const { service, orm } = setup();

    await expect(service.getByIdOrSlug('kids-club-kadikoy', { id: 'not-a-uuid' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(detailCall(orm).params).toEqual({ key: 'kids-club-kadikoy', published: 'published' });
  });
});

describe('VenuesService.getByIdOrSlug', () => {
  it('UUID ile ilanı id üzerinden arar', async () => {
    const { service, orm } = setup();

    await expect(service.getByIdOrSlug(VENUE_UUID)).rejects.toBeInstanceOf(NotFoundException);

    const { text, params } = detailCall(orm);
    expect(text).toContain('v.id = :key');
    expect(params.key).toBe(VENUE_UUID);
  });

  it('büyük harfli UUID girdisini küçük harfe çevirip aratır', async () => {
    const { service, orm } = setup();

    await expect(service.getByIdOrSlug(VENUE_UUID.toUpperCase())).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(detailCall(orm).params.key).toBe(VENUE_UUID);
  });

  it('slug ile ilanı slug kolonundan arar', async () => {
    const { service, orm } = setup();

    await expect(service.getByIdOrSlug('kids-club-kadikoy')).rejects.toBeInstanceOf(NotFoundException);

    const { text, params } = detailCall(orm);
    expect(text).toContain('v.slug = :key');
    expect(params.key).toBe('kids-club-kadikoy');
  });

  it.each([
    ['büyük harf ve boşluk içeren', 'Bad Slug!'],
    ['tire ile başlayan', '-kids-club'],
    ['ardışık tire içeren', 'kids--club'],
    ['boş string', ''],
    ['noktalama içeren', 'kids.club'],
  ])('%s geçersiz girdiyi 400 ile reddeder ve veritabanına gitmez', async (_label, input) => {
    const { service, orm } = setup();

    const error = await captureRejection(service.getByIdOrSlug(input));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getStatus()).toBe(400);
    expect(orm.calls).toHaveLength(0);
  });

  it('160 karakteri aşan slug için 400 döner', async () => {
    const { service, orm } = setup();
    const tooLong = 'a'.repeat(161);

    const error = await captureRejection(service.getByIdOrSlug(tooLong));

    expect(error.getStatus()).toBe(400);
    expect(orm.calls).toHaveLength(0);
  });

  it('veritabanında bulunamayan geçerli bir slug için 404 döner', async () => {
    const { service } = setup();

    const error = await captureRejection(service.getByIdOrSlug('olmayan-yer'));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getStatus()).toBe(404);
  });

  it('bulunan ilanı camelCase alanlarla ve ilk onaylı fotoğrafın URL ile döndürür', async () => {
    const { service, orm } = setup((q: OrmCall) => {
      if (q.op === 'getRawOne' && q.entity === 'Venue') {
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
        };
      }
      if (q.op === 'find' && q.entity === 'VenuePhoto') {
        return [{ id: 'p1', url: 'https://cdn.example/p1.jpg', sortOrder: 0, moderationStatus: 'approved' }];
      }
      if (q.op === 'getRawOne' && q.entity === 'Review') {
        return { count: 3, cleanliness: '4.7', fun: null, safety: '4.5' };
      }
    });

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
      photos: [{ id: 'p1', url: 'https://cdn.example/p1.jpg', sortOrder: 0, moderationStatus: 'approved' }],
      openingHours: [],
      city: 'İstanbul',
      district: 'Kadıköy',
      categoryRatings: { cleanliness: 4.7, fun: null, safety: 4.5 },
    });
    expect(orm.find('find', 'VenuePhoto')?.args[0]).toMatchObject({
      where: { venueId: VENUE_UUID, moderationStatus: 'approved' },
      order: { sortOrder: 'ASC' },
    });
  });

  it('açılış saatlerini HH:MM biçiminde ve gün sırasıyla döndürür', async () => {
    const { service, orm } = setup((q: OrmCall) => {
      if (q.op === 'getRawOne' && q.entity === 'Venue') return { id: VENUE_UUID, average_rating: '0.00' };
      if (q.op === 'find' && q.entity === 'VenueHours') {
        return [
          { dayOfWeek: 0, opensAt: '20:00:00', closesAt: '02:30:00' },
          { dayOfWeek: 1, opensAt: '09:15:30', closesAt: null },
        ];
      }
    });

    const venue = await service.getByIdOrSlug(VENUE_UUID);

    expect(venue.openingHours).toEqual([
      { dayOfWeek: 0, opensAt: '20:00', closesAt: '02:30' },
      { dayOfWeek: 1, opensAt: '09:15', closesAt: null },
    ]);
    expect(orm.find('find', 'VenueHours')?.args[0]).toMatchObject({
      where: { venueId: VENUE_UUID, isClosed: false },
      order: { dayOfWeek: 'ASC' },
    });
  });

  it('yayınlanmış yorumu olmayan ilanda categoryRatings ve boş district null döner', async () => {
    const { service } = setup((q: OrmCall) => {
      if (q.op === 'getRawOne' && q.entity === 'Venue') {
        return {
          id: VENUE_UUID,
          slug: 'kids-club-kadikoy',
          name: 'Kids Club',
          venue_type: 'playground',
          city: 'İstanbul',
          district: null,
          average_rating: '0.00',
          review_count: 0,
        };
      }
      if (q.op === 'getRawOne' && q.entity === 'Review') {
        return { count: 0, cleanliness: null, fun: null, safety: null };
      }
    });

    const venue = await service.getByIdOrSlug(VENUE_UUID);

    expect(venue.categoryRatings).toBeNull();
    expect(venue.district).toBeNull();
    expect(venue.photos).toEqual([]);
    expect(venue.photoUrl).toBeNull();
  });

  it('kategori ortalamalarını yalnızca yayınlanmış yorumlardan, 1 ondalıkla hesaplar', async () => {
    const { service, orm } = setup((q: OrmCall) =>
      q.op === 'getRawOne' && q.entity === 'Venue' ? { id: VENUE_UUID, average_rating: '0' } : undefined,
    );

    await service.getByIdOrSlug(VENUE_UUID);

    const ratings = orm.find('getRawOne', 'Review') as OrmCall;
    expect(ratings.params).toEqual({ venueId: VENUE_UUID, status: 'published' });
    expect(ratings.text).toContain('ROUND(AVG(r.cleanlinessRating)::numeric, 1)');
    expect(ratings.text).toContain('ROUND(AVG(r.funRating)::numeric, 1)');
    expect(ratings.text).toContain('ROUND(AVG(r.safetyRating)::numeric, 1)');
    expect(ratings.text).toContain('COUNT(*)::int');
  });
});

describe('VenuesService.list', () => {
  it('city slug parametresini şehir karşılaştırmasında bağlı değer olarak kullanır', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ city: 'istanbul' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).toContain('kidspot_slugify(v.city) = kidspot_slugify(:city)');
    expect(params.city).toBe('istanbul');
  });

  it('city parametresi yoksa şehir koşulu eklemez', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({});

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).not.toContain('kidspot_slugify(v.city)');
    expect(params).toEqual({ status: 'published' });
  });

  it('q her kelimeyi önek terimi yapan temizlenmiş tsquery olarak bağlanır (liste ve sayım)', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ q: "müze & KAŞİF'):*" });

    await service.list(dto);

    for (const call of [countCall(orm), listCall(orm)]) {
      expect(call.text).toContain("v.searchVector @@ to_tsquery('simple', :q)");
      expect(call.text).not.toContain('websearch_to_tsquery');
      expect(call.params.q).toBe('müze:* & KAŞİF:*');
    }
  });

  it('harf/rakam içermeyen q verilmemiş gibi davranır (arama koşulu eklenmez)', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ q: '!! <-> ()' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).not.toContain('searchVector');
    expect(params).toEqual({ status: 'published' });
  });

  it('openNow=false query parametresi açık-şimdi filtresi uygulamaz', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ openNow: 'false' });
    expect(dto.openNow).toBe(false);

    await service.list(dto);

    expect(countCall(orm).text).not.toContain('h.day_of_week');
  });

  it('openNow=true query parametresi açık-şimdi filtresini uygular', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ openNow: 'true' });

    await service.list(dto);

    const { text } = countCall(orm);
    expect(text).toContain('h.day_of_week = EXTRACT(DOW FROM (now() AT TIME ZONE v.timezone))::int');
    expect(text).toContain('h.closes_at <= h.opens_at');
  });

  it('lat verilip lng verilmezse 400 döner', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ lat: '41.0' });

    const error = await captureRejection(service.list(dto));

    expect(error.getStatus()).toBe(400);
    expect(orm.calls).toHaveLength(0);
  });

  it('ageFrom/ageTo aralık çakışmasını age_min <= ageTo AND age_max >= ageFrom olarak uygular', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ ageFrom: '3', ageTo: '6' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).toContain('v.ageMin <= :ageTo');
    expect(text).toContain('v.ageMax >= :ageFrom');
    expect(params).toMatchObject({ ageTo: 6, ageFrom: 3 });
  });

  it('yalnızca ageFrom verilirse sadece alt sınır koşulunu ekler', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ ageFrom: '13' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).toContain('v.ageMax >= :ageFrom');
    expect(text).not.toContain('v.ageMin <=');
    expect(params).toEqual({ status: 'published', ageFrom: 13 });
  });

  it('yalnızca ageTo verilirse sadece üst sınır koşulunu ekler', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ ageTo: '2' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).toContain('v.ageMin <= :ageTo');
    expect(text).not.toContain('v.ageMax >=');
    expect(params).toEqual({ status: 'published', ageTo: 2 });
  });

  it('ageFrom ageTo değerinden büyükse 400 döner', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ ageFrom: '10', ageTo: '5' });

    const error = await captureRejection(service.list(dto));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getStatus()).toBe(400);
    expect(orm.calls).toHaveLength(0);
  });

  it('ageFrom ve ageTo eşitse tek yaş gibi filtreler', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ ageFrom: '5', ageTo: '5' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).toContain('v.ageMin <= :ageTo');
    expect(text).toContain('v.ageMax >= :ageFrom');
    expect(params).toEqual({ status: 'published', ageTo: 5, ageFrom: 5 });
  });

  it('mevcut age parametresi çalışmaya devam eder', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ age: '4' });

    await service.list(dto);

    const { text, params } = countCall(orm);
    expect(text).toContain('v.ageMin <= :age AND v.ageMax >= :age');
    expect(params).toEqual({ status: 'published', age: 4 });
  });

  it('sort=distance lat/lng olmadan 400 döner', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ sort: 'distance' });

    const error = await captureRejection(service.list(dto));

    expect(error.getStatus()).toBe(400);
    expect(orm.calls).toHaveLength(0);
  });

  it('lat/lng ile mesafeyi hesaplar, yarıçapla sınırlar ve en yakını önce sıralar', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ lat: '41', lng: '29', radiusMeters: '5000', sort: 'distance' });

    await service.list(dto);

    const call = listCall(orm);
    expect(call.text).toContain('distance_meters');
    expect(call.text).toContain('ST_DWithin(v.location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius)');
    const order = orderBy(call);
    expect(order[0][0]).toMatch(/^ST_Distance\(v\.location, /);
    expect(order[0].slice(1)).toEqual(['ASC', 'NULLS LAST']);
    expect(order[1]).toEqual(['v.averageRating', 'DESC']);
    expect(call.params).toMatchObject({ lng: 29, lat: 41, radius: 5000 });
  });

  it('sort=rating en yüksek puanlıyı önce sıralar, mesafeyi yalnızca eşitlikte kullanır', async () => {
    const { service, orm } = setup();
    const dto = await parseListQuery({ lat: '41', lng: '29', sort: 'rating' });

    await service.list(dto);

    const order = orderBy(listCall(orm));
    expect(order[0]).toEqual(['v.averageRating', 'DESC']);
    expect(order[1]).toEqual(['v.reviewCount', 'DESC']);
    expect(order[2][0]).toMatch(/^ST_Distance/);
  });

  it('liste satırlarını district ve distanceMeters ile eşler', async () => {
    const { service } = setup((q: OrmCall) => {
      if (q.op === 'getCount') return 1;
      if (q.op === 'getRawMany') {
        return [
          {
            id: VENUE_UUID,
            slug: 'kids-club-kadikoy',
            name: 'Kids Club',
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
            average_rating: '4.50',
            review_count: 3,
            lat: 40.99,
            lng: 29.02,
            distance_meters: '1234.6',
            is_open_now: true,
            photo_url: null,
          },
        ];
      }
    });
    const dto = await parseListQuery({ lat: '41', lng: '29' });

    const result = await service.list(dto);

    expect(result.items[0]).toMatchObject({
      city: 'İstanbul',
      district: 'Kadıköy',
      distanceMeters: 1235,
      averageRating: 4.5,
    });
  });

  it('toplam sayıyı ve sayfa bilgisini döndürür', async () => {
    const { service, orm } = setup((q: OrmCall) => (q.op === 'getCount' ? 42 : undefined));
    const dto = await parseListQuery({ page: '2', limit: '10' });

    const result = await service.list(dto);

    expect(result).toMatchObject({ page: 2, limit: 10, total: 42, hasMore: true, items: [] });
    const paging = listCall(orm).chain.filter((c) => c.method === 'limit' || c.method === 'offset');
    expect(paging.map((c) => [c.method, ...c.args])).toEqual([
      ['limit', 10],
      ['offset', 10],
    ]);
  });
});

describe('VenuesService.listCities', () => {
  it('şehir satırlarını camelCase alanlara ve sıralamayı koruyarak eşler', async () => {
    const { service } = setup((q: OrmCall) =>
      q.op === 'getRawMany'
        ? [
            { city: 'Istanbul', country: 'TR', slug: 'istanbul', venue_count: 12 },
            { city: 'Ankara', country: 'TR', slug: 'ankara', venue_count: 3 },
          ]
        : undefined,
    );

    await expect(service.listCities()).resolves.toEqual([
      { city: 'Istanbul', country: 'TR', slug: 'istanbul', venueCount: 12 },
      { city: 'Ankara', country: 'TR', slug: 'ankara', venueCount: 3 },
    ]);
  });

  it('yayında ilan yoksa boş liste döner', async () => {
    const { service } = setup();

    await expect(service.listCities()).resolves.toEqual([]);
  });
});
