import { describe, expect, it } from 'vitest';
import { routes, switchLocalePath } from './routes';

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
  ] as const)('switches %s to %s', (path, target, expected) => {
    expect(switchLocalePath(path, target)).toBe(expected);
  });
});
