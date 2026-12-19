import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDictionary } from '@/i18n';
import { routes } from '@/i18n/routes';

const mocks = vi.hoisted(() => ({
  venueForViewer: vi.fn(),
  auth: { status: 'signedIn' as 'signedIn' | 'signedOut' | 'unavailable' | 'loading', user: { id: 'u1', email: null } },
}));

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => null,
  getAccessToken: async () => null,
}));

vi.mock('@/lib/account-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/account-api')>();
  return {
    ...actual,
    accountApi: { venueForViewer: (...args: unknown[]) => mocks.venueForViewer(...args) },
  };
});

vi.mock('@/components/auth/use-auth', () => ({
  useAuth: () => mocks.auth,
}));

import { VenueOwnerActions } from './venue-owner-actions';

const t = getDictionary('tr');
const SLUG = 'gunes-park';

const apiVenue = (canEdit: boolean) => ({
  id: 'v1',
  slug: SLUG,
  name: 'Güneş Park',
  venueType: 'playground',
  status: 'published',
  version: 3,
  canEdit,
});

/** Lets pending promises from the effect settle before asserting an absence. */
const settle = () => act(() => Promise.resolve());

describe('VenueOwnerActions', () => {
  beforeEach(() => {
    mocks.venueForViewer.mockReset();
    mocks.auth = { status: 'signedIn', user: { id: 'u1', email: null } };
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('shows the edit link to the owner when canEdit is true', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue(true));
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    const link = await screen.findByRole('link', { name: t.venueEditor.editButton });
    expect(link).toHaveAttribute('href', routes('tr').venueEdit(SLUG));
    expect(mocks.venueForViewer).toHaveBeenCalledWith(SLUG);
  });

  it('shows the edit link in English with the English edit route', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue(true));
    render(<VenueOwnerActions locale="en" slug={SLUG} />);

    const link = await screen.findByRole('link', { name: getDictionary('en').venueEditor.editButton });
    expect(link).toHaveAttribute('href', routes('en').venueEdit(SLUG));
  });

  it('renders nothing when canEdit is false', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue(false));
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    await waitFor(() => expect(mocks.venueForViewer).toHaveBeenCalled());
    await settle();
    expect(screen.queryByRole('link', { name: t.venueEditor.editButton })).toBeNull();
  });

  it('renders nothing when canEdit is missing from the payload', async () => {
    mocks.venueForViewer.mockResolvedValue({ id: 'v1', version: 3 });
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    await waitFor(() => expect(mocks.venueForViewer).toHaveBeenCalled());
    await settle();
    expect(screen.queryByRole('link', { name: t.venueEditor.editButton })).toBeNull();
  });

  it('renders nothing when the venue request fails', async () => {
    mocks.venueForViewer.mockRejectedValue(new Error('network down'));
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    await waitFor(() => expect(mocks.venueForViewer).toHaveBeenCalled());
    await settle();
    expect(screen.queryByRole('link', { name: t.venueEditor.editButton })).toBeNull();
  });

  it('does not request the venue or render the link when signed out', async () => {
    mocks.auth = { status: 'signedOut', user: undefined as never };
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    await settle();
    expect(mocks.venueForViewer).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: t.venueEditor.editButton })).toBeNull();
  });

  it('shows the saved notice when the page was opened with ?updated=1', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue(true));
    window.history.replaceState({}, '', `/mekan/${SLUG}?updated=1`);
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    expect(await screen.findByText(t.account.venueSaved, { exact: false })).toBeInTheDocument();
  });

  it('does not show the saved notice without the updated flag', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue(true));
    render(<VenueOwnerActions locale="tr" slug={SLUG} />);

    await screen.findByRole('link', { name: t.venueEditor.editButton });
    expect(screen.queryByText(t.account.venueSaved, { exact: false })).toBeNull();
  });
});
