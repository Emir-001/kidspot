import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { CONSENT_COOKIE, openCookieSettings, readConsent } from '@/lib/cookie-consent';
import { CookieBanner } from './cookie-banner';

function clearConsent() {
  document.cookie = `${CONSENT_COOKIE}=; Max-Age=0; Path=/`;
}

describe('CookieBanner', () => {
  beforeEach(clearConsent);

  it('appears when no choice is stored, with the short text and the policy link', () => {
    render(<CookieBanner locale="tr" />);
    const banner = screen.getByRole('region', { name: 'Çerez tercihleriniz' });
    expect(banner).toHaveTextContent('Zorunlu çerezler kullanırız.');
    expect(screen.getByRole('link', { name: 'Çerezler hakkında' })).toHaveAttribute('href', '/gizlilik#cerezler');
  });

  it('gives the three choices identical styling (reject is as prominent as accept)', () => {
    render(<CookieBanner locale="tr" />);
    const reject = screen.getByRole('button', { name: 'Tümünü reddet' });
    const necessary = screen.getByRole('button', { name: 'Yalnızca zorunlu' });
    const accept = screen.getByRole('button', { name: 'Tümünü kabul et' });
    expect(reject.className).toBe(accept.className);
    expect(necessary.className).toBe(accept.className);
    // One row of three on every screen size.
    expect(accept.parentElement).toHaveClass('grid-cols-3');
  });

  it.each([
    ['Tümünü reddet', 'rejected'],
    ['Yalnızca zorunlu', 'necessary'],
    ['Tümünü kabul et', 'all'],
  ] as const)('stores "%s" as %s and hides', async (label, stored) => {
    const user = userEvent.setup();
    render(<CookieBanner locale="tr" />);
    await user.click(screen.getByRole('button', { name: label }));
    expect(readConsent()).toBe(stored);
    expect(screen.queryByRole('region', { name: 'Çerez tercihleriniz' })).not.toBeInTheDocument();
  });

  it('stays hidden once a choice exists and reopens from the footer link', async () => {
    document.cookie = `${CONSENT_COOKIE}=rejected; Path=/`;
    render(<CookieBanner locale="en" />);
    expect(screen.queryByRole('region', { name: 'Your cookie preferences' })).not.toBeInTheDocument();

    act(() => openCookieSettings());
    expect(await screen.findByRole('region', { name: 'Your cookie preferences' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'About cookies' })).toHaveAttribute('href', '/en/privacy#cookies');
  });

  it('sits above the mobile tab bar, and at the bottom edge from md up', () => {
    render(<CookieBanner locale="tr" />);
    const banner = screen.getByRole('region', { name: 'Çerez tercihleriniz' });
    expect(banner).toHaveClass('bottom-[var(--bottom-nav-h)]', 'md:bottom-0');
  });
});
