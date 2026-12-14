import { BadRequestException } from '@nestjs/common';
import { parseBody } from '../../../../test/body-pipe';
import { CreateVenueDto } from './create-venue.dto';

const base = {
  name: 'Kids Club',
  venueType: 'cafe',
  lat: 41.01,
  lng: 28.97,
  address: 'Test Sokak 1, İstanbul',
  city: 'İstanbul',
  country: 'TR',
};

describe('CreateVenueDto numeric coercion', () => {
  it('ageMin "5" ve lat/lng metin sayıları sayıya çevrilir', async () => {
    const dto = await parseBody(CreateVenueDto, { ...base, ageMin: '5', lat: '41.01', lng: '-73.5' });

    expect(dto).toMatchObject({ ageMin: 5, lat: 41.01, lng: -73.5 });
  });

  it.each([
    ['ageMin', true],
    ['ageMin', [3]],
    ['ageMax', ''],
    ['lat', '1e1'],
    ['lng', true],
  ])('%s = %j → 400 (sayıya çevrilmez)', async (field, value) => {
    await expect(parseBody(CreateVenueDto, { ...base, [field]: value })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
