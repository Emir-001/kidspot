import { plainToInstance } from 'class-transformer';
import { IsInt, IsNumber, IsString, validate } from 'class-validator';
import { IsOptionalNonNull, ToNumber } from './body-fields';

class NumberBody {
  @ToNumber()
  @IsInt()
  count?: unknown;
}

class FloatBody {
  @ToNumber()
  @IsNumber()
  value?: unknown;
}

class NonNullBody {
  @IsOptionalNonNull()
  @IsString()
  name?: unknown;
}

const transformed = <T extends object>(cls: new () => T, raw: Record<string, unknown>) =>
  plainToInstance(cls, raw);

describe('ToNumber', () => {
  it('sayı olarak gelen değeri olduğu gibi bırakır', () => {
    expect(transformed(NumberBody, { count: 2 }).count).toBe(2);
    expect(transformed(FloatBody, { value: -1.5 }).value).toBe(-1.5);
  });

  it('"2" ve "-1.5" gibi sayısal metinleri sayıya çevirir', () => {
    expect(transformed(NumberBody, { count: '2' }).count).toBe(2);
    expect(transformed(FloatBody, { value: '-1.5' }).value).toBe(-1.5);
  });

  it.each([
    ['boolean true', true],
    ['tek elemanlı dizi', [1]],
    ['boş metin', ''],
    ['sayı olmayan metin', 'abc'],
    ['bilimsel gösterim metni', '1e2'],
  ])('%s sayıya çevrilmez (olduğu gibi kalır)', (_label, value) => {
    expect(transformed(NumberBody, { count: value }).count).toEqual(value);
    expect(transformed(FloatBody, { value }).value).toEqual(value);
  });

  it.each([
    ['boolean true', true],
    ['tek elemanlı dizi', [1]],
    ['boş metin', ''],
    ['sayı olmayan metin', 'abc'],
    ['bilimsel gösterim metni', '1e2'],
  ])('%s @IsInt/@IsNumber tarafından reddedilir', async (_label, value) => {
    const intErrors = await validate(transformed(NumberBody, { count: value }));
    const floatErrors = await validate(transformed(FloatBody, { value }));

    expect(intErrors.map((e) => e.property)).toContain('count');
    expect(floatErrors.map((e) => e.property)).toContain('value');
  });
});

describe('IsOptionalNonNull', () => {
  it('alan hiç gönderilmezse hiçbir doğrulayıcı çalışmaz', async () => {
    expect(await validate(transformed(NonNullBody, {}))).toHaveLength(0);
  });

  it('null gönderilirse "must not be null" hatası üretir', async () => {
    const errors = await validate(transformed(NonNullBody, { name: null }));

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('name');
    expect(errors[0].constraints).toHaveProperty('isDefined');
    expect(errors[0].constraints?.isDefined).toContain('must not be null');
  });

  it('geçerli değer geçer ve diğer doğrulayıcılar hâlâ çalışır', async () => {
    expect(await validate(transformed(NonNullBody, { name: 'Kids Club' }))).toHaveLength(0);
    const wrongType = await validate(transformed(NonNullBody, { name: 42 }));
    expect(wrongType[0].constraints).toHaveProperty('isString');
  });
});
