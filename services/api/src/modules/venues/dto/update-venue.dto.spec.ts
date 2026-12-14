import { BadRequestException } from '@nestjs/common';
import { parseBody } from '../../../../test/body-pipe';
import { UpdateVenueDto } from './update-venue.dto';

/** Fields whose column is NOT NULL: an explicit null is a 400, not a clear. */
const NOT_NULL_FIELDS = [
  'name',
  'venueType',
  'ageMin',
  'ageMax',
  'lat',
  'lng',
  'address',
  'city',
  'country',
  'priceRange',
  'hasParking',
  'hasWc',
  'hasBabyChanging',
  'isAccessible',
  'isIndoor',
  'isOutdoor',
] as const;

describe('UpdateVenueDto version (optimistic lock)', () => {
  it('version alanı olmadan istek 400 ile reddedilir', async () => {
    await expect(parseBody(UpdateVenueDto, { name: 'Kids Club' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['0', 0],
    ['negatif sayı', -1],
    ['ondalıklı sayı', 1.5],
    ['ondalıklı metin', '1.5'],
    ['sayı olmayan metin', 'abc'],
    ['boş metin', ''],
    ['null', null],
    ['boolean true', true],
    ['tek elemanlı dizi', [1]],
  ])('version %s iken 400 döner', async (_label, version) => {
    await expect(parseBody(UpdateVenueDto, { version, name: 'Kids Club' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('geçerli tam sayı version (1) kabul edilir', async () => {
    const dto = await parseBody(UpdateVenueDto, { version: 1 });

    expect(dto.version).toBe(1);
  });

  it('metin olarak gelen tam sayı ("2") sayıya çevrilir', async () => {
    const dto = await parseBody(UpdateVenueDto, { version: '2', name: 'Kids Club' });

    expect(dto.version).toBe(2);
    expect(typeof dto.version).toBe('number');
  });

  it('version ile birlikte gönderilen değişiklik alanları korunur', async () => {
    const dto = await parseBody(UpdateVenueDto, { version: 5, city: 'Ankara', hasWc: true });

    expect(dto).toMatchObject({ version: 5, city: 'Ankara', hasWc: true });
  });
});

describe('UpdateVenueDto explicit null', () => {
  it.each(NOT_NULL_FIELDS)('%s null → 400 (NOT NULL kolon)', async (field) => {
    await expect(parseBody(UpdateVenueDto, { version: 1, [field]: null })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each(['description', 'phone', 'website'])('%s null → kabul edilir (nullable, temizler)', async (field) => {
    const dto = await parseBody(UpdateVenueDto, { version: 1, [field]: null });

    expect(dto[field as 'description' | 'phone' | 'website']).toBeNull();
  });

  it('alan hiç gönderilmezse (undefined) 400 değildir', async () => {
    await expect(parseBody(UpdateVenueDto, { version: 1 })).resolves.toBeInstanceOf(UpdateVenueDto);
  });
});
