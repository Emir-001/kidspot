import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const resetPasswordForEmail = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { resetPasswordForEmail } }),
  getAccessToken: async () => null,
}));

import { ForgotPasswordForm } from './forgot-password-form';

async function submit(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.type(screen.getByLabelText('E-posta adresi'), email);
  await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));
}

describe('ForgotPasswordForm', () => {
  beforeEach(() => resetPasswordForEmail.mockReset());
  afterEach(() => vi.useRealTimers());

  it('validates the email before calling Supabase', async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordForm locale="tr" />);
    await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));
    expect(screen.getByText('E-posta adresinizi yazın.')).toBeInTheDocument();
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('requests a reset email that returns through the callback to the reset page', async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    const user = userEvent.setup();
    render(<ForgotPasswordForm locale="tr" />);
    await submit(user, 'ebeveyn@ornek.com');
    expect(resetPasswordForEmail).toHaveBeenCalledWith('ebeveyn@ornek.com', {
      redirectTo: `${window.location.origin}/auth/callback?next=%2Fsifre-yenile`,
    });
  });

  it('uses the English callback and reset page for /en', async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    const user = userEvent.setup();
    render(<ForgotPasswordForm locale="en" />);
    await user.type(screen.getByLabelText('Email address'), 'parent@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(resetPasswordForEmail).toHaveBeenCalledWith('parent@example.com', {
      redirectTo: `${window.location.origin}/en/auth/callback?next=%2Fen%2Freset-password`,
    });
  });

  it('answers identically whether or not the account exists (no enumeration)', async () => {
    // Supabase answers success for both; even an unexpected non-429 failure must not leak.
    const outcomes = [{ error: null }, { error: { code: 'user_not_found', status: 400 } }];
    const texts: string[] = [];
    for (const outcome of outcomes) {
      resetPasswordForEmail.mockResolvedValueOnce({ data: {}, ...outcome });
      const user = userEvent.setup();
      const { unmount } = render(<ForgotPasswordForm locale="tr" />);
      await submit(user, 'biri@ornek.com');
      const status = await screen.findByRole('status');
      texts.push(status.textContent ?? '');
      unmount();
    }
    expect(texts[0]).toBe(texts[1]);
    expect(texts[0]).toContain('Bu adresle kayıtlı bir hesap varsa biri@ornek.com');
  });

  it('locks resending for 60 seconds, then unlocks', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<ForgotPasswordForm locale="tr" />);
    await submit(user, 'ebeveyn@ornek.com');

    const resend = await screen.findByRole('button', { name: /Tekrar göndermek için \d+ sn bekleyin/ });
    expect(resend).toBeDisabled();
    await user.click(resend);
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    const ready = screen.getByRole('button', { name: 'Bağlantıyı tekrar gönder' });
    expect(ready).toBeEnabled();
    await user.click(ready);
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(2);
  });

  it('shows a separate message on 429 and does not start the lock', async () => {
    resetPasswordForEmail.mockResolvedValue({ data: null, error: { code: 'over_email_send_rate_limit', status: 429 } });
    const user = userEvent.setup();
    render(<ForgotPasswordForm locale="tr" />);
    await submit(user, 'ebeveyn@ornek.com');
    expect(await screen.findByRole('alert')).toHaveTextContent('Çok fazla deneme yapıldı');
    expect(screen.queryByText('E-postanızı kontrol edin')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' })).toBeEnabled();
  });
});
