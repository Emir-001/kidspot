import { BadRequestException } from '@nestjs/common';
import { NoNullBytesPipe } from './no-null-bytes.pipe';

describe('NoNullBytesPipe', () => {
  const pipe = new NoNullBytesPipe();

  it('NUL iceren string i invalid_input koduyla reddeder', () => {
    try {
      pipe.transform('a\u0000b');
      fail('should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({ code: 'invalid_input' });
    }
  });

  it('ic ice nesne, dizi ve anahtarlarda da yakalar', () => {
    expect(() => pipe.transform({ q: 'a\u0000b' })).toThrow(BadRequestException);
    expect(() => pipe.transform({ a: [{ b: ['x', 'y\u0000'] }] })).toThrow(BadRequestException);
    expect(() => pipe.transform({ 'k\u0000ey': 'v' })).toThrow(BadRequestException);
  });

  it('temiz degerleri aynen dondurur', () => {
    const value = { q: 'park', n: 3, list: ['a', 'b'], nested: { ok: true }, none: null };
    expect(pipe.transform(value)).toBe(value);
    expect(pipe.transform('merhaba')).toBe('merhaba');
    expect(pipe.transform(undefined)).toBeUndefined();
  });
});
