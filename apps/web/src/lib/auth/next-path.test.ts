import { describe, expect, it } from 'vitest';
import { safeNextPath, withNext } from './next-path';

const FALLBACK = '/hesap';

describe('safeNextPath', () => {
  it.each([
    ['/mekan/ornek-kafe', '/mekan/ornek-kafe'],
    ['/en/venue/x?tab=reviews#yorumlar', '/en/venue/x?tab=reviews#yorumlar'],
    ['/kesfet?sehir=istanbul&yas=3-5', '/kesfet?sehir=istanbul&yas=3-5'],
    ['/', '/'],
  ])('keeps the relative path %s', (input, expected) => {
    expect(safeNextPath(input, FALLBACK)).toBe(expected);
  });

  it.each([
    ['absolute URL', 'https://evil.example/phish'],
    ['protocol-relative URL', '//evil.example/phish'],
    ['backslash host', '/\\evil.example'],
    ['backslash anywhere', '/mekan\\..\\x'],
    ['javascript: scheme', 'javascript:alert(1)'],
    ['data: scheme', 'data:text/html,hi'],
    ['no leading slash', 'mekan/x'],
    ['tab inside', '/\t/evil.example'],
    ['newline inside', '/mekan\n/x'],
    ['leading space', ' /mekan/x'],
    ['auth callback loop', '/auth/callback?next=/hesap'],
    ['English auth callback loop', '/en/auth/callback'],
    ['empty', ''],
  ])('rejects %s', (_label, input) => {
    expect(safeNextPath(input, FALLBACK)).toBe(FALLBACK);
  });

  it('rejects null, undefined and overly long values', () => {
    expect(safeNextPath(null, FALLBACK)).toBe(FALLBACK);
    expect(safeNextPath(undefined, FALLBACK)).toBe(FALLBACK);
    expect(safeNextPath(`/${'a'.repeat(3000)}`, FALLBACK)).toBe(FALLBACK);
  });
});

describe('withNext', () => {
  it('appends an encoded, safe next path', () => {
    expect(withNext('/giris', '/mekan/x?a=1')).toBe('/giris?next=%2Fmekan%2Fx%3Fa%3D1');
  });

  it('drops unsafe or missing targets', () => {
    expect(withNext('/giris', '//evil.example')).toBe('/giris');
    expect(withNext('/giris', null)).toBe('/giris');
  });
});
