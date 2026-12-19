import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDictionary } from '@/i18n';
import { AccountApiError } from '@/lib/account-api';

const mocks = vi.hoisted(() => ({
  venueForViewer: vi.fn(),
  updateVenue: vi.fn(),
  router: { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() },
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
    accountApi: {
      venueForViewer: (...args: unknown[]) => mocks.venueForViewer(...args),
      updateVenue: (...args: unknown[]) => mocks.updateVenue(...args),
    },
  };
});

// The map needs canvas, which jsdom lacks; the picker is not under test here.
vi.mock('./location-picker', () => ({ LocationPicker: () => null }));

vi.mock('@/components/auth/use-auth', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => mocks.router,
  usePathname: () => '/mekan/gunes-park/duzenle',
}));

import { EditVenueView } from './edit-venue-view';

const v = getDictionary('tr').venueEditor;
const SLUG = 'gunes-park';

const apiVenue = (overrides: Record<string, unknown> = {}) => ({
  id: 'v1',
  slug: SLUG,
  name: 'Güneş Park',
  description: '',
  venueType: 'playground',
  status: 'published',
  version: 3,
  canEdit: true,
  ageMin: 0,
  ageMax: 12,
  lat: 41.0082,
  lng: 28.9784,
  address: 'Atatürk Caddesi No: 12',
  city: 'İstanbul',
  country: 'TR',
  phone: '',
  website: '',
  priceRange: 'medium',
  hasWc: true,
  hasBabyChanging: false,
  hasParking: false,
  isAccessible: false,
  isIndoor: true,
  isOutdoor: false,
  ...overrides,
});

/** jsdom does not implement <dialog>.showModal(); mirror it with the `open` attribute. */
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

const conflict = () => new AccountApiError('conflict', 409, 'version_conflict');

async function renderLoaded() {
  render(<EditVenueView locale="tr" slug={SLUG} />);
  return screen.findByLabelText(v.name);
}

const submitButton = () => screen.getByRole('button', { name: v.submitEdit });
const conflictDialog = () => document.querySelector('dialog') as HTMLDialogElement;

describe('EditVenueView', () => {
  beforeEach(() => {
    mocks.venueForViewer.mockReset();
    mocks.updateVenue.mockReset();
    mocks.router.replace.mockReset();
    mocks.auth = { status: 'signedIn', user: { id: 'u1', email: null } };
  });

  it('opens the conflict dialog when the save returns 409 version_conflict', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue());
    mocks.updateVenue.mockRejectedValueOnce(conflict());
    const user = userEvent.setup();
    const nameInput = await renderLoaded();

    await user.clear(nameInput);
    await user.type(nameInput, 'Yeni Ad');
    await user.click(submitButton());

    await waitFor(() => expect(conflictDialog()).toHaveAttribute('open'));
    expect(conflictDialog()).toHaveTextContent(v.conflictTitle);
    expect(mocks.updateVenue).toHaveBeenCalledWith('v1', { version: 3, name: 'Yeni Ad' });
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it('reloads the latest venue from the conflict dialog and shows the fresh values', async () => {
    mocks.venueForViewer
      .mockResolvedValueOnce(apiVenue())
      .mockResolvedValueOnce(apiVenue({ name: 'Başkası Güncelledi', version: 4 }));
    mocks.updateVenue.mockRejectedValueOnce(conflict());
    const user = userEvent.setup();
    const nameInput = await renderLoaded();

    await user.clear(nameInput);
    await user.type(nameInput, 'Benim Adım');
    await user.click(submitButton());
    await waitFor(() => expect(conflictDialog()).toHaveAttribute('open'));

    await user.click(screen.getByRole('button', { name: v.conflictReload }));

    await waitFor(() => expect(mocks.venueForViewer).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(conflictDialog()).not.toHaveAttribute('open'));
    expect(await screen.findByLabelText(v.name)).toHaveValue('Başkası Güncelledi');
    expect(await screen.findByText(v.reloaded)).toBeInTheDocument();
  });

  it('sends the next save with the version from the reloaded venue', async () => {
    mocks.venueForViewer
      .mockResolvedValueOnce(apiVenue())
      .mockResolvedValueOnce(apiVenue({ name: 'Başkası Güncelledi', version: 4 }));
    mocks.updateVenue.mockRejectedValueOnce(conflict()).mockResolvedValueOnce(apiVenue({ version: 5 }));
    const user = userEvent.setup();
    const nameInput = await renderLoaded();

    await user.clear(nameInput);
    await user.type(nameInput, 'Benim Adım');
    await user.click(submitButton());
    await waitFor(() => expect(conflictDialog()).toHaveAttribute('open'));
    await user.click(screen.getByRole('button', { name: v.conflictReload }));
    await waitFor(() => expect(conflictDialog()).not.toHaveAttribute('open'));

    const reloadedName = await screen.findByLabelText(v.name);
    await user.clear(reloadedName);
    await user.type(reloadedName, 'Yeni Ad');
    await user.click(submitButton());

    await waitFor(() => expect(mocks.updateVenue).toHaveBeenCalledTimes(2));
    expect(mocks.updateVenue).toHaveBeenLastCalledWith('v1', { version: 4, name: 'Yeni Ad' });
  });

  it('disables the submit button and ignores repeat submits while the save is in flight', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue());
    // Never settles: the request stays in flight for the whole test.
    mocks.updateVenue.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const nameInput = await renderLoaded();

    await user.clear(nameInput);
    await user.type(nameInput, 'Yeni Ad');
    const button = submitButton();
    await user.click(button);

    await waitFor(() => expect(button).toBeDisabled());
    fireEvent.submit(button.closest('form') as HTMLFormElement);
    expect(mocks.updateVenue).toHaveBeenCalledTimes(1);
  });

  it('does not show the owner form when the viewer cannot edit the venue', async () => {
    mocks.venueForViewer.mockResolvedValue(apiVenue({ canEdit: false }));
    render(<EditVenueView locale="tr" slug={SLUG} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(v.forbiddenTitle);
    expect(screen.queryByLabelText(v.name)).toBeNull();
  });
});
