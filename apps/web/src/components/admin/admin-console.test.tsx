import { render, screen, waitFor } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountApiError } from '@/lib/account-api';

const NOT_FOUND = 'NEXT_HTTP_ERROR_FALLBACK;404';
const replace = vi.fn();
const me = vi.fn();

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_HTTP_ERROR_FALLBACK;404');
  },
  useRouter: () => ({ replace }),
  usePathname: () => '/yonetim',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../auth/use-auth', () => ({
  useAuth: () => ({ status: 'signedIn', user: { id: 'u1', email: 'a@b.c' } }),
}));
vi.mock('@/lib/account-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/account-api')>()),
  accountApi: { me: () => me() },
}));
vi.mock('@/lib/admin-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin-api')>()),
  adminApi: {
    summary: vi.fn().mockResolvedValue({ pendingReviews: 2, pendingPhotos: 1, pendingVenues: 0, openReports: 3 }),
    reviews: vi.fn().mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, hasMore: false }),
  },
}));

import { AdminConsole } from './admin-console';

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? <p data-testid="boundary">{this.state.error.message}</p> : this.props.children;
  }
}

const renderConsole = () =>
  render(
    <Boundary>
      <AdminConsole locale="tr" />
    </Boundary>,
  );

describe('AdminConsole access', () => {
  beforeEach(() => {
    me.mockReset();
    replace.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('renders the 404 for a signed-in parent and never shows console UI', async () => {
    me.mockResolvedValue({ role: 'parent' });
    renderConsole();
    expect((await screen.findByTestId('boundary')).textContent).toBe(NOT_FOUND);
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('renders the 404 when the profile does not exist', async () => {
    me.mockRejectedValue(new AccountApiError('notFound', 404));
    renderConsole();
    expect((await screen.findByTestId('boundary')).textContent).toBe(NOT_FOUND);
  });

  it('shows the tabs and counters to an admin, with roving tabindex', async () => {
    me.mockResolvedValue({ role: 'admin' });
    renderConsole();
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(screen.getByText('Açık şikâyet').nextElementSibling?.textContent).toBe('3'));
  });

  it('offers a retry instead of a 404 on a server error', async () => {
    me.mockRejectedValue(new AccountApiError('server', 500));
    renderConsole();
    expect(await screen.findByRole('button', { name: 'Tekrar dene' })).toBeTruthy();
    expect(screen.queryByTestId('boundary')).toBeNull();
  });
});
