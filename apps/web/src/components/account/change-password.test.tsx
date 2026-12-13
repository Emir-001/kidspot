import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const signInWithPassword = vi.fn();
const updateUser = vi.fn();
const signOut = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { getUser, signInWithPassword, updateUser, signOut } }),
  getAccessToken: async () => null,
}));

import { ChangePasswordSection } from './change-password';

const EMAIL_USER = { id: 'u1', email: 'veli@ornek.com', identities: [{ provider: 'email' }] };
const GOOGLE_USER = { id: 'u2', email: 'veli@gmail.com', identities: [{ provider: 'google' }] };
const CURRENT = 'Eski-Sifre-2025';
const NEW = 'Yeni-Sifre-2026';

type User = ReturnType<typeof userEvent.setup>;

async function fill(user: User, { current, password, confirm }: { current?: string; password: string; confirm: string }) {
  if (current !== undefined) await user.type(await screen.findByLabelText('Mevcut şifre'), current);
  await user.type(await screen.findByLabelText('Yeni şifre'), password);
  await user.type(screen.getByLabelText('Yeni şifre (tekrar)'), confirm);
  await user.click(screen.getByRole('button', { name: 'Şifreyi değiştir' }));
}

describe('ChangePasswordSection', () => {
  beforeEach(() => {
    getUser.mockReset().mockResolvedValue({ data: { user: EMAIL_USER }, error: null });
    signInWithPassword.mockReset().mockResolvedValue({ data: { user: { id: 'u1' }, session: {} }, error: null });
    updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
    signOut.mockReset().mockResolvedValue({ error: null });
  });

  it('blocks the update when the current password is wrong', async () => {
    signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'invalid_credentials', status: 400 },
    });
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="tr" />);
    await fill(user, { current: 'Yanlis-Sifre-1', password: NEW, confirm: NEW });

    expect(await screen.findByText('Mevcut şifreniz hatalı.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mevcut şifre')).toHaveAttribute('aria-invalid', 'true');
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'veli@ornek.com', password: 'Yanlis-Sifre-1' });
    expect(updateUser).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('verifies the current password, updates, clears the fields and confirms', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="tr" />);
    await fill(user, { current: CURRENT, password: NEW, confirm: NEW });

    expect(await screen.findByText('Şifreniz güncellendi.')).toBeInTheDocument();
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'veli@ornek.com', password: CURRENT });
    expect(updateUser).toHaveBeenCalledWith({ password: NEW });
    expect(signInWithPassword.mock.invocationCallOrder[0]).toBeLessThan(updateUser.mock.invocationCallOrder[0]);
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' });
    expect(screen.getByLabelText('Mevcut şifre')).toHaveValue('');
    expect(screen.getByLabelText('Yeni şifre')).toHaveValue('');
    expect(screen.getByLabelText('Yeni şifre (tekrar)')).toHaveValue('');
  });

  it('requires the current password', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="tr" />);
    await fill(user, { password: NEW, confirm: NEW });

    expect(await screen.findByText('Mevcut şifrenizi yazın.')).toBeInTheDocument();
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('rejects a new password equal to the current one without calling Supabase', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="tr" />);
    await fill(user, { current: NEW, password: NEW, confirm: NEW });

    expect(await screen.findByText('Yeni şifre eskisiyle aynı olamaz.')).toBeInTheDocument();
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('shows same_password / weak_password from Supabase on the new password field', async () => {
    updateUser.mockResolvedValueOnce({ data: {}, error: { code: 'same_password', status: 422 } });
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="en" />);
    await user.type(await screen.findByLabelText('Current password'), CURRENT);
    await user.type(screen.getByLabelText('New password'), NEW);
    await user.type(screen.getByLabelText('New password (again)'), NEW);
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('The new password cannot be the same as the old one.')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveAttribute('aria-invalid', 'true');
    expect(signOut).not.toHaveBeenCalled();

    updateUser.mockResolvedValueOnce({ data: {}, error: { code: 'weak_password', status: 422 } });
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/This password was not accepted/)).toBeInTheDocument();
  });

  it('lets a Google-only account set a first password without a current one', async () => {
    getUser.mockResolvedValue({ data: { user: GOOGLE_USER }, error: null });
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="tr" />);

    expect(await screen.findByText(/henüz bir KidSpot şifreniz yok/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Mevcut şifre')).not.toBeInTheDocument();
    await fill(user, { password: NEW, confirm: NEW });

    expect(await screen.findByText('Şifreniz güncellendi.')).toBeInTheDocument();
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).toHaveBeenCalledWith({ password: NEW });
  });

  it('offers a retry when the account cannot be loaded', async () => {
    getUser.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    render(<ChangePasswordSection locale="tr" />);
    expect(await screen.findByText('Şifre ayarları yüklenemedi.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.getByLabelText('Mevcut şifre')).toBeInTheDocument());
  });
});
