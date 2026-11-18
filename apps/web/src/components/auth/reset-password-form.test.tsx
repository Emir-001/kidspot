import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSession = vi.fn();
const updateUser = vi.fn();
const signOut = vi.fn();
const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { getSession, updateUser, signOut } }),
  getAccessToken: async () => null,
}));

import { ResetPasswordForm } from './reset-password-form';

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, labels: [string, string, string], pw: string) {
  await user.type(await screen.findByLabelText(labels[0]), pw);
  await user.type(screen.getByLabelText(labels[1]), pw);
  await user.click(screen.getByRole('button', { name: labels[2] }));
}

const TR_LABELS: [string, string, string] = ['Yeni şifre', 'Yeni şifre (tekrar)', 'Şifreyi güncelle'];

describe('ResetPasswordForm', () => {
  beforeEach(() => {
    getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    updateUser.mockReset();
    signOut.mockReset().mockResolvedValue({ error: null });
    replace.mockReset();
  });

  it('shows an expired-link state with a way to request a new one when there is no session', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    render(<ResetPasswordForm locale="tr" />);
    expect(await screen.findByText('Bağlantının süresi dolmuş')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Yeni bağlantı iste' })).toHaveAttribute('href', '/sifremi-unuttum');
    expect(screen.queryByLabelText('Yeni şifre')).not.toBeInTheDocument();
  });

  it('links to the English forgot page for /en', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    render(<ResetPasswordForm locale="en" />);
    expect(await screen.findByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/en/forgot-password');
  });

  it('rejects short and mismatched passwords without calling Supabase', async () => {
    const user = userEvent.setup();
    render(<ResetPasswordForm locale="tr" />);
    await user.type(await screen.findByLabelText('Yeni şifre'), 'kisa');
    await user.type(screen.getByLabelText('Yeni şifre (tekrar)'), 'baska');
    await user.click(screen.getByRole('button', { name: 'Şifreyi güncelle' }));
    expect(screen.getByText('Şifreniz en az 8 karakter olmalı.')).toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Yeni şifre'));
    await user.type(screen.getByLabelText('Yeni şifre'), 'Uzun-Sifre-2026');
    await user.click(screen.getByRole('button', { name: 'Şifreyi güncelle' }));
    expect(screen.getByText('Şifreler eşleşmiyor.')).toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('shows the strength hint while typing', async () => {
    const user = userEvent.setup();
    render(<ResetPasswordForm locale="tr" />);
    await user.type(await screen.findByLabelText('Yeni şifre'), 'Uzun-Sifre-2026');
    expect(screen.getByText(/Şifre gücü: Güçlü/)).toBeInTheDocument();
  });

  it('updates the password, signs out other sessions and goes to the account page', async () => {
    updateUser.mockResolvedValue({ data: {}, error: null });
    const user = userEvent.setup();
    render(<ResetPasswordForm locale="tr" />);
    await fillAndSubmit(user, TR_LABELS, 'Uzun-Sifre-2026');

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/hesap?password=updated'));
    expect(updateUser).toHaveBeenCalledWith({ password: 'Uzun-Sifre-2026' });
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' });
  });

  it('still redirects when signing out other sessions fails', async () => {
    updateUser.mockResolvedValue({ data: {}, error: null });
    signOut.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    render(<ResetPasswordForm locale="en" />);
    await fillAndSubmit(user, ['New password', 'New password (again)', 'Update password'], 'Long-Password-2026');
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/en/account?password=updated'));
  });

  it('falls back to the expired state when the session vanished during submit', async () => {
    updateUser.mockResolvedValue({ data: {}, error: { name: 'AuthSessionMissingError', status: 400 } });
    const user = userEvent.setup();
    render(<ResetPasswordForm locale="tr" />);
    await fillAndSubmit(user, TR_LABELS, 'Uzun-Sifre-2026');
    expect(await screen.findByText('Bağlantının süresi dolmuş')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows the same-password error', async () => {
    updateUser.mockResolvedValue({ data: {}, error: { code: 'same_password', status: 422 } });
    const user = userEvent.setup();
    render(<ResetPasswordForm locale="tr" />);
    await fillAndSubmit(user, TR_LABELS, 'Uzun-Sifre-2026');
    expect(await screen.findByRole('alert')).toHaveTextContent('Yeni şifre eskisiyle aynı olamaz.');
  });
});
