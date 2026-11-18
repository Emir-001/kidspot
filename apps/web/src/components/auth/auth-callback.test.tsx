import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSession, exchangeCodeForSession, verifyOtp, replace, me, sync } = vi.hoisted(() => ({
  getSession: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  replace: vi.fn(),
  me: vi.fn(),
  sync: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/lib/supabase/config', () => ({ isSupabaseConfigured: true }));
vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({
    auth: { getSession, exchangeCodeForSession, verifyOtp, signOut: vi.fn().mockResolvedValue({ error: null }) },
  }),
  getAccessToken: async () => 'token',
}));
vi.mock('@/lib/account-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/account-api')>();
  return { ...actual, accountApi: { ...actual.accountApi, me, sync } };
});

import { AccountApiError } from '@/lib/account-api';
import { AuthCallback } from './auth-callback';

const SESSION = { data: { session: { user: { id: 'u1', email: 'ebeveyn@ornek.com' } } } };

function visit(search: string) {
  window.history.pushState({}, '', `/auth/callback${search}`);
}

describe('AuthCallback', () => {
  beforeEach(() => {
    getSession.mockReset().mockResolvedValue(SESSION);
    exchangeCodeForSession.mockReset();
    verifyOtp.mockReset();
    replace.mockReset();
    me.mockReset();
    sync.mockReset();
    window.localStorage.clear();
  });

  it('sends a recovery return straight to the reset page without the profile sync', async () => {
    visit('?next=%2Fsifre-yenile');
    render(<AuthCallback locale="tr" />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/sifre-yenile'));
    expect(me).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();
    expect(screen.queryByText('Son bir adım')).not.toBeInTheDocument();
  });

  it('treats type=recovery as a recovery return even with another next', async () => {
    visit('?type=recovery&next=%2Fhesap');
    render(<AuthCallback locale="en" />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/en/reset-password'));
    expect(me).not.toHaveBeenCalled();
  });

  it('never follows an unsafe next', async () => {
    me.mockResolvedValue({ onboarded: true });
    visit('?next=https%3A%2F%2Fevil.example');
    render(<AuthCallback locale="tr" />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/hesap'));
  });

  it('explains an expired or reused recovery link and links to a new request', async () => {
    visit('?next=%2Fen%2Freset-password&error=access_denied&error_code=otp_expired');
    render(<AuthCallback locale="en" />);
    expect(await screen.findByText('This link has expired')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/en/forgot-password');
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows the recovery error when no session can be established', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    visit('?next=%2Fsifre-yenile');
    render(<AuthCallback locale="tr" />);
    expect(await screen.findByText('Bağlantının süresi dolmuş')).toBeInTheDocument();
  });

  it('keeps the normal error state for non-recovery links', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    visit('?next=%2Fhesap');
    render(<AuthCallback locale="tr" />);
    expect(await screen.findByText('Bağlantı kullanılamadı')).toBeInTheDocument();
  });

  describe('OAuth return (Google / Apple) without a profile', () => {
    beforeEach(() => {
      me.mockRejectedValue(new AccountApiError('profileIncomplete', 403, 'profile_incomplete'));
    });

    it('lands in onboarding instead of redirecting on', async () => {
      visit('?next=%2Fmekan%2Fx');
      render(<AuthCallback locale="tr" />);
      expect(await screen.findByRole('heading', { name: 'Son bir adım' })).toBeInTheDocument();
      expect(screen.getByLabelText('Doğum yılınız')).toBeInTheDocument();
      expect(replace).not.toHaveBeenCalled();
    });

    it('cannot skip the age and consent gate', async () => {
      const user = userEvent.setup();
      visit('?next=%2Fmekan%2Fx');
      render(<AuthCallback locale="tr" />);
      await user.click(await screen.findByRole('button', { name: 'Devam et' }));
      expect(screen.getByText('Doğum yılınızı seçin.')).toBeInTheDocument();
      expect(screen.getByText(/Kullanım Koşulları’nı kabul edin/)).toBeInTheDocument();
      expect(sync).not.toHaveBeenCalled();
      expect(replace).not.toHaveBeenCalled();
    });

    it('finishes only after a valid adult onboarding, then continues to next', async () => {
      sync.mockResolvedValue({ id: 'u1' });
      const user = userEvent.setup();
      visit('?next=%2Fmekan%2Fx');
      render(<AuthCallback locale="tr" />);
      await screen.findByRole('heading', { name: 'Son bir adım' });
      await user.selectOptions(screen.getByLabelText('Doğum yılınız'), '1990');
      await user.click(screen.getByRole('checkbox', { name: /Kullanım Koşulları/ }));
      await user.click(screen.getByRole('checkbox', { name: /Gizlilik Politikası/ }));
      await user.click(screen.getByRole('button', { name: 'Devam et' }));
      await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/mekan/x'));
      expect(sync).toHaveBeenCalledWith(expect.objectContaining({ birthYear: 1990, acceptTerms: true, acceptPrivacy: true }));
    });

    it('treats a profile row that is not age-verified as needing onboarding too', async () => {
      me.mockReset().mockResolvedValue({ id: 'u1', onboarded: false });
      visit('?next=%2Fhesap');
      render(<AuthCallback locale="tr" />);
      expect(await screen.findByRole('heading', { name: 'Son bir adım' })).toBeInTheDocument();
      expect(replace).not.toHaveBeenCalled();
    });
  });
});
