import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from './auth/use-auth';

const nav = vi.hoisted(() => ({ pathname: '/', search: '' }));
const auth = vi.hoisted(() => ({ state: { status: 'signedOut' } as AuthState }));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('./auth/use-auth', () => ({ useAuth: () => auth.state }));

import { activeBottomTab, BottomNav } from './bottom-nav';

describe('activeBottomTab', () => {
  it('maps Turkish paths to tabs', () => {
    expect(activeBottomTab('/', 'list', 'tr')).toBe('home');
    expect(activeBottomTab('/kesfet', 'list', 'tr')).toBe('explore');
    expect(activeBottomTab('/kesfet', 'map', 'tr')).toBe('map');
    expect(activeBottomTab('/mekan/minik-kasif', 'list', 'tr')).toBe('explore');
    expect(activeBottomTab('/hesap', 'list', 'tr')).toBe('account');
    expect(activeBottomTab('/giris', 'list', 'tr')).toBe('account');
    expect(activeBottomTab('/kayit', 'list', 'tr')).toBe('account');
  });

  it('maps English paths to tabs', () => {
    expect(activeBottomTab('/en', 'list', 'en')).toBe('home');
    expect(activeBottomTab('/en/explore', 'map', 'en')).toBe('map');
    expect(activeBottomTab('/en/venue/x', 'list', 'en')).toBe('explore');
    expect(activeBottomTab('/en/sign-in', 'list', 'en')).toBe('account');
  });

  it('has no active tab on pages outside the four sections', () => {
    expect(activeBottomTab('/gizlilik', 'list', 'tr')).toBeNull();
    expect(activeBottomTab('/istanbul', 'list', 'tr')).toBeNull();
    expect(activeBottomTab(null, 'list', 'tr')).toBeNull();
  });
});

describe('BottomNav', () => {
  beforeEach(() => {
    nav.pathname = '/';
    nav.search = '';
    auth.state = { status: 'signedOut' };
  });

  const bar = (name: string) => screen.getByRole('navigation', { name });
  const tabLabels = (name: string) => within(bar(name)).getAllByRole('link').map((link) => link.textContent);

  it('renders four localized tabs and marks the current one', () => {
    render(<BottomNav locale="tr" />);
    expect(tabLabels('Hızlı gezinme')).toEqual(['Ana sayfa', 'Keşfet', 'Harita', 'Hesabım']);
    expect(screen.getByRole('link', { name: 'Ana sayfa' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Keşfet' })).not.toHaveAttribute('aria-current');
  });

  it('marks Map as current on the explore map view and keeps the filters in both explore tabs', () => {
    nav.pathname = '/kesfet';
    nav.search = 'sehir=istanbul&gorunum=harita';
    render(<BottomNav locale="tr" />);
    expect(screen.getByRole('link', { name: 'Harita' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Keşfet' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Harita' })).toHaveAttribute('href', '/kesfet?sehir=istanbul&gorunum=harita');
    expect(screen.getByRole('link', { name: 'Keşfet' })).toHaveAttribute('href', '/kesfet?sehir=istanbul');
  });

  it('marks Explore as current on the list view', () => {
    nav.pathname = '/kesfet';
    render(<BottomNav locale="tr" />);
    expect(screen.getByRole('link', { name: 'Keşfet' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Harita' })).toHaveAttribute('href', '/kesfet?gorunum=harita');
  });

  it('sends signed-out visitors to sign-in, returning to the account page', () => {
    render(<BottomNav locale="tr" />);
    expect(screen.getByRole('link', { name: 'Hesabım' })).toHaveAttribute('href', '/giris?next=%2Fhesap');
  });

  it('links signed-in users straight to their account (English)', () => {
    auth.state = { status: 'signedIn', user: { id: 'u1', email: 'a@b.c' } };
    nav.pathname = '/en/account';
    render(<BottomNav locale="en" />);
    const account = screen.getByRole('link', { name: 'Account' });
    expect(account).toHaveAttribute('href', '/en/account');
    expect(account).toHaveAttribute('aria-current', 'page');
    expect(tabLabels('Quick navigation')).toEqual(['Home', 'Explore', 'Map', 'Account']);
  });

  it('is mobile-only (hidden from the md breakpoint up)', () => {
    render(<BottomNav locale="tr" />);
    expect(bar('Hızlı gezinme')).toHaveClass('md:hidden');
  });
});
