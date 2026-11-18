import { describe, expect, it } from 'vitest';
import { routes, switchLocalePath } from './routes';

describe('legal routes', () => {
  it('builds localized privacy and terms URLs', () => {
    expect(routes('tr')).toMatchObject({ privacy: '/gizlilik', terms: '/kullanim-kosullari' });
    expect(routes('en')).toMatchObject({ privacy: '/en/privacy', terms: '/en/terms' });
  });

  it.each([
    ['/gizlilik', 'en', '/en/privacy'],
    ['/kullanim-kosullari', 'en', '/en/terms'],
    ['/en/privacy', 'tr', '/gizlilik'],
    ['/en/terms', 'tr', '/kullanim-kosullari'],
  ] as const)('switches %s to %s', (path, target, expected) => {
    expect(switchLocalePath(path, target)).toBe(expected);
  });
});

describe('account routes', () => {
  it('builds localized account URLs', () => {
    expect(routes('tr')).toMatchObject({ signIn: '/giris', signUp: '/kayit', account: '/hesap', authCallback: '/auth/callback' });
    expect(routes('en')).toMatchObject({
      signIn: '/en/sign-in',
      signUp: '/en/sign-up',
      account: '/en/account',
      authCallback: '/en/auth/callback',
    });
  });

  it.each([
    ['/giris', 'en', '/en/sign-in'],
    ['/kayit', 'en', '/en/sign-up'],
    ['/hesap', 'en', '/en/account'],
    ['/auth/callback', 'en', '/en/auth/callback'],
    ['/en/sign-in', 'tr', '/giris'],
    ['/en/account', 'tr', '/hesap'],
    ['/sifremi-unuttum', 'en', '/en/forgot-password'],
    ['/sifre-yenile', 'en', '/en/reset-password'],
    ['/en/forgot-password', 'tr', '/sifremi-unuttum'],
    ['/en/reset-password', 'tr', '/sifre-yenile'],
  ] as const)('switches %s to %s', (path, target, expected) => {
    expect(switchLocalePath(path, target)).toBe(expected);
  });
});
