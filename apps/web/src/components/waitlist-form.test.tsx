import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WaitlistForm } from './waitlist-form';

const cities = [{ slug: 'istanbul', name: 'Istanbul' }];

function setup(submit = vi.fn().mockResolvedValue({ ok: true, alreadyRegistered: false }), minFillMs = 0) {
  const user = userEvent.setup();
  const { container } = render(<WaitlistForm cities={cities} submit={submit} minFillMs={minFillMs} />);
  return {
    user,
    container,
    submit,
    email: screen.getByLabelText('E-posta adresiniz'),
    consent: screen.getByRole('checkbox'),
    button: screen.getByRole('button', { name: 'Listeye katıl' }),
  };
}

describe('<WaitlistForm />', () => {
  it('does not submit without email and consent, shows both errors and focuses the email field', async () => {
    const { user, submit, email, consent, button } = setup();
    await user.click(button);

    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByText('E-posta adresinizi yazın.')).toBeInTheDocument();
    expect(screen.getByText('Devam etmek için açık rıza kutusunu işaretleyin.')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(consent).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveFocus();
  });

  it('rejects an invalid email', async () => {
    const { user, submit, email, consent, button } = setup();
    await user.type(email, 'ebeveyn@ornek');
    await user.click(consent);
    await user.click(button);

    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByText(/Geçerli bir e-posta adresi yazın/)).toBeInTheDocument();
  });

  it('requires the consent checkbox even with a valid email', async () => {
    const { user, submit, email, consent, button } = setup();
    await user.type(email, 'ebeveyn@ornek.com');
    await user.click(button);

    expect(submit).not.toHaveBeenCalled();
    expect(consent).toHaveFocus();
    expect(consent).toHaveAccessibleDescription('Devam etmek için açık rıza kutusunu işaretleyin.');
  });

  it('consent checkbox is not pre-checked', () => {
    const { consent } = setup();
    expect(consent).not.toBeChecked();
  });

  it('submits valid input and shows the success state', async () => {
    const { user, submit, email, consent, button } = setup();
    await user.type(email, 'ebeveyn@ornek.com');
    await user.selectOptions(screen.getByLabelText('Şehriniz (isteğe bağlı)'), 'Istanbul');
    await user.click(consent);
    await user.click(button);

    expect(submit).toHaveBeenCalledWith({ email: 'ebeveyn@ornek.com', city: 'Istanbul', consent: true }, 'tr');
    expect(await screen.findByRole('status')).toHaveTextContent('Listeye eklendiniz');
  });

  it('shows a friendly message for an already registered email (409)', async () => {
    const { user, email, consent, button } = setup(vi.fn().mockResolvedValue({ ok: true, alreadyRegistered: true }));
    await user.type(email, 'ebeveyn@ornek.com');
    await user.click(consent);
    await user.click(button);

    expect(await screen.findByRole('status')).toHaveTextContent('Zaten listedesiniz');
  });

  it('keeps the form and announces an error when the API fails', async () => {
    const { user, email, consent, button } = setup(vi.fn().mockResolvedValue({ ok: false, reason: 'network' }));
    await user.type(email, 'ebeveyn@ornek.com');
    await user.click(consent);
    await user.click(button);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuya ulaşılamadı');
    expect(screen.getByLabelText('E-posta adresiniz')).toHaveValue('ebeveyn@ornek.com');
    expect(screen.getByRole('button', { name: 'Listeye katıl' })).toBeEnabled();
  });

  it('fakes success without calling the API when the honeypot is filled', async () => {
    const { user, container, submit, email, consent, button } = setup();
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]')!;
    expect(trap).toHaveAttribute('tabindex', '-1');
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
    await user.type(email, 'bot@spam.com');
    await user.click(consent);
    await user.type(trap, 'http://spam.example');
    await user.click(button);

    expect(submit).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('Listeye eklendiniz');
  });

  it('fakes success without calling the API when submitted faster than the minimum fill time', async () => {
    const { user, submit, email, consent, button } = setup(undefined, 60_000);
    await user.type(email, 'fast@bot.com');
    await user.click(consent);
    await user.click(button);

    expect(submit).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toBeInTheDocument();
  });
});
