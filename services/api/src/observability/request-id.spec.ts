import { isSafeRequestId, requestIdOf, resolveRequestId } from './request-id';

const UUID = /^[0-9a-f-]{36}$/;

describe('resolveRequestId', () => {
  it('makul formattaki x-request-id degerini korur', () => {
    expect(resolveRequestId('abc-123_DEF')).toBe('abc-123_DEF');
    expect(resolveRequestId('a'.repeat(64))).toBe('a'.repeat(64));
  });

  it.each([
    ['64 karakterden uzun', 'a'.repeat(65)],
    ['bosluk', 'abc def'],
    ['satir sonu (header enjeksiyonu)', 'abc\r\nSet-Cookie: x=1'],
    ['HTML', '<script>alert(1)</script>'],
    ['bos', ''],
  ])('%s ise yeni UUID uretir', (_name, value) => {
    expect(resolveRequestId(value)).toMatch(UUID);
  });

  it('header yoksa veya dizi ise yeni UUID uretir', () => {
    expect(resolveRequestId(undefined)).toMatch(UUID);
    expect(resolveRequestId(['a', 'b'])).toMatch(UUID);
  });

  it('isSafeRequestId yalnizca string kabul eder', () => {
    expect(isSafeRequestId(12)).toBe(false);
    expect(isSafeRequestId('ok-1')).toBe(true);
  });
});

describe('requestIdOf', () => {
  it('logger atadigi req.id degerini kullanir', () => {
    expect(requestIdOf({ id: 'from-logger', headers: { 'x-request-id': 'other' } })).toBe('from-logger');
  });

  it('req.id yoksa header dogrulanarak okunur', () => {
    expect(requestIdOf({ headers: { 'x-request-id': 'good-id' } })).toBe('good-id');
    expect(requestIdOf({ headers: { 'x-request-id': 'bad id!' } })).toMatch(UUID);
  });
});
