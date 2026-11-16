import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signUp = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { signUp } }),
  getAccessToken: async () => null,
}));

import { SignUpForm } from './sign-up-form';

async function fillValid(user: ReturnType<typeof userEvent.setup>, birthYear: string) {
  await user.type(screen.getByLabelText('E-posta adresi'), 'ebeveyn@ornek.com');
  await user.type(screen.getByLabelText('Şifre'), 'Uzun-Sifre-2026');
  await user.selectOptions(screen.getByLabelText('Doğum yılınız'), birthYear);
  await user.click(screen.getByRole('checkbox', { name: /Kullanım Koşulları/ }));
  await user.click(screen.getByRole('checkbox', { name: /Gizlilik Politikası/ }));
}

describe('SignUpForm', () => {
  beforeEach(() => {
    signUp.mockReset();
    window.localStorage.clear();
  });

  it('starts with every consent box unticked', () => {
    render(<SignUpForm locale="tr" next="/hesap" />);
    for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked();
  });

  it('shows separate errors for missing consents and birth year, without signing up', async () => {
    const user = userEvent.setup();
    render(<SignUpForm locale="tr" next="/hesap" />);
    await user.type(screen.getByLabelText('E-posta adresi'), 'ebeveyn@ornek.com');
    await user.type(screen.getByLabelText('Şifre'), 'Uzun-Sifre-2026');
    await user.click(screen.getByRole('button', { name: 'Hesap oluştur' }));

    expect(screen.getByText('Doğum yılınızı seçin.')).toBeInTheDocument();
    expect(screen.getByText('Devam etmek için Kullanım Koşulları’nı kabul edin.')).toBeInTheDocument();
    expect(screen.getByText('Devam etmek için Gizlilik Politikası’nı okuduğunuzu onaylayın.')).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it('refuses under-18s kindly and stores nothing', async () => {
    const user = userEvent.setup();
    render(<SignUpForm locale="tr" next="/hesap" />);
    const underageYear = String(new Date().getFullYear() - 15);
    await fillValid(user, underageYear);
    await user.click(screen.getByRole('button', { name: 'Hesap oluştur' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('18 yaş ve üzeri');
    expect(signUp).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('ks_pending_signup')).toBeNull();
  });

  it('signs up an adult and asks them to check their email', async () => {
    signUp.mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null });
    const user = userEvent.setup();
    render(<SignUpForm locale="tr" next="/mekan/x" />);
    await fillValid(user, '1990');
    await user.click(screen.getByRole('button', { name: 'Hesap oluştur' }));

    expect(await screen.findByText('E-postanızı kontrol edin')).toBeInTheDocument();
    expect(signUp).toHaveBeenCalledWith({
      email: 'ebeveyn@ornek.com',
      password: 'Uzun-Sifre-2026',
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=%2Fmekan%2Fx` },
    });
    expect(JSON.parse(window.localStorage.getItem('ks_pending_signup') ?? '{}').body).toMatchObject({
      birthYear: 1990,
      acceptTerms: true,
      acceptPrivacy: true,
      marketingOptIn: false,
    });
  });
});
