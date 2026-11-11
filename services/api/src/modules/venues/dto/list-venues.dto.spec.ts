import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ListVenuesDto } from './list-venues.dto';

const queryPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

function transformQuery(raw: Record<string, unknown>): Promise<ListVenuesDto> {
  return queryPipe.transform(raw, { type: 'query', metatype: ListVenuesDto });
}

describe('ListVenuesDto openNow transform', () => {
  it('"false" metnini boolean false olarak çevirir ve doğrulamadan geçer', async () => {
    const dto = await transformQuery({ openNow: 'false' });

    expect(dto.openNow).toBe(false);
  });

  it('"true" metnini boolean true olarak çevirir', async () => {
    const dto = await transformQuery({ openNow: 'true' });

    expect(dto.openNow).toBe(true);
  });

  it('openNow verilmezse değer tanımsız kalır', async () => {
    const dto = await transformQuery({});

    expect(dto.openNow).toBeUndefined();
  });

  it('boolean false değerini de false olarak korur', async () => {
    const dto = await transformQuery({ openNow: false });

    expect(dto.openNow).toBe(false);
  });
});

describe('ListVenuesDto city filter', () => {
  it('city slug değerini olduğu gibi taşır', async () => {
    const dto = await transformQuery({ city: 'istanbul' });

    expect(dto.city).toBe('istanbul');
  });

  it('100 karakteri aşan city değerini reddeder', async () => {
    await expect(transformQuery({ city: 'a'.repeat(101) })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('ListVenuesDto pagination defaults', () => {
  it('sayfa ve limit verilmezse page=1 ve limit=20 kullanır', async () => {
    const dto = await transformQuery({});

    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
    expect(dto.offset).toBe(0);
  });

  it('limit 100 üstüne çıkarsa reddeder', async () => {
    await expect(transformQuery({ limit: '101' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ListVenuesDto age range and sort', () => {
  it('ageFrom ve ageTo metinlerini tamsayıya çevirir', async () => {
    const dto = await transformQuery({ ageFrom: '3', ageTo: '6' });

    expect(dto.ageFrom).toBe(3);
    expect(dto.ageTo).toBe(6);
  });

  it.each([
    ['ageFrom', '-1'],
    ['ageFrom', '19'],
    ['ageTo', '19'],
    ['ageTo', '2.5'],
    ['ageTo', 'abc'],
  ])('%s=%s değerini reddeder', async (key, value) => {
    await expect(transformQuery({ [key]: value })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('0 ve 18 sınır değerlerini kabul eder', async () => {
    const dto = await transformQuery({ ageFrom: '0', ageTo: '18' });

    expect(dto.ageFrom).toBe(0);
    expect(dto.ageTo).toBe(18);
  });

  it.each(['distance', 'rating'])('sort=%s kabul edilir', async (sort) => {
    const dto = await transformQuery({ sort });

    expect(dto.sort).toBe(sort);
  });

  it('bilinmeyen sort değerini reddeder', async () => {
    await expect(transformQuery({ sort: 'name' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
