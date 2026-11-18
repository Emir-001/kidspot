import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const signInWithOAuth = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { signInWithOAuth } }),
  getAccessToken: async () => null,
}));

import { parseAuthProviders } from '@/lib/auth/providers';
import { OAuthButtons } from './oauth-buttons';

describe('parseAuthProviders', () => {
  it.each([
    [undefined, []],
    ['', []],
    ['google', ['google']],
    ['google,apple', ['google', 'apple']],
    [' Apple , GOOGLE ', ['google', 'apple']],
    ['facebook,github', []],
  ])('parses %j', (raw, expected) => {
    expect(parseAuthProviders(raw)).toEqual(expected);
  });
});

describe('OAuthButtons', () => {
  beforeEach(() => signInWithOAuth.mockReset());
  afterEach(() => vi.unstubAllEnvs());

  it('is hidden by default (no env)', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', '');
    const { container } = render(<OAuthButtons locale="tr" next="/hesap" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows only the providers listed in NEXT_PUBLIC_AUTH_PROVIDERS', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', 'google');
    render(<OAuthButtons locale="tr" next="/hesap" />);
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apple ile devam et' })).not.toBeInTheDocument();
  });

  it('shows both buttons, in English too', () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', 'google,apple');
    render(<OAuthButtons locale="en" next="/en/account" />);
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeInTheDocument();
  });

  it('starts the OAuth flow with a callback redirect that keeps `next`', async () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', 'google,apple');
    signInWithOAuth.mockResolvedValue({ data: {}, error: null });
    const user = userEvent.setup();
    render(<OAuthButtons locale="tr" next="/mekan/x" />);
    await user.click(screen.getByRole('button', { name: 'Apple ile devam et' }));
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'apple',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=%2Fmekan%2Fx` },
    });
  });

  it('reports a failed start and re-enables the buttons', async () => {
    vi.stubEnv('NEXT_PUBLIC_AUTH_PROVIDERS', 'google');
    signInWithOAuth.mockResolvedValue({ data: {}, error: { status: 400, code: 'provider_disabled' } });
    const user = userEvent.setup();
    render(<OAuthButtons locale="tr" next="/hesap" />);
    await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bu hesapla giriş başlatılamadı');
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeEnabled();
  });
});
