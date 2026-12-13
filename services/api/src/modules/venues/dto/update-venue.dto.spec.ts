import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateVenueDto } from './update-venue.dto';

/** Same pipe configuration as main.ts (global ValidationPipe), so the DTO runs exactly as in production. */
const bodyPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

function parseBody(raw: Record<string, unknown>): Promise<UpdateVenueDto> {
  return bodyPipe.transform(raw, { type: 'body', metatype: UpdateVenueDto }) as Promise<UpdateVenueDto>;
}

describe('UpdateVenueDto version (optimistic lock)', () => {
  it('version alanı olmadan istek 400 ile reddedilir', async () => {
    await expect(parseBody({ name: 'Kids Club' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['0', 0],
    ['negatif sayı', -1],
    ['ondalıklı sayı', 1.5],
    ['ondalıklı metin', '1.5'],
    ['sayı olmayan metin', 'abc'],
    ['boş metin', ''],
    ['null', null],
  ])('version %s iken 400 döner', async (_label, version) => {
    await expect(parseBody({ version, name: 'Kids Club' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('geçerli tam sayı version (1) kabul edilir', async () => {
    const dto = await parseBody({ version: 1 });

    expect(dto.version).toBe(1);
  });

  it('metin olarak gelen tam sayı ("2") sayıya çevrilir', async () => {
    const dto = await parseBody({ version: '2', name: 'Kids Club' });

    expect(dto.version).toBe(2);
    expect(typeof dto.version).toBe('number');
  });

  it('version ile birlikte gönderilen değişiklik alanları korunur', async () => {
    const dto = await parseBody({ version: 5, city: 'Ankara', hasWc: true });

    expect(dto).toMatchObject({ version: 5, city: 'Ankara', hasWc: true });
  });
});
