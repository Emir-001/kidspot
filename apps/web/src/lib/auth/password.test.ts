import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateUser = vi.fn();
const signOut = vi.fn();
const getUser = vi.fn();
const signInWithPassword = vi.fn();
vi.mock('../supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { updateUser, signOut, getUser, signInWithPassword } }),
}));

import {
  changePassword,
  getPasswordAccount,
  validateNewPassword,
  validatePasswordChange,
  verifyCurrentPassword,
} from './password';

describe('validateNewPassword', () => {
  it('requires both fields', () => {
    expect(validateNewPassword({ password: '', confirm: '' })).toEqual({
      password: 'passwordRequired',
      confirm: 'confirmRequired',
    });
  });
  it('enforces the minimum length', () => {
    expect(validateNewPassword({ password: 'kisa', confirm: 'kisa' })).toEqual({ password: 'passwordTooShort' });
  });
  it('enforces the lowercase / uppercase / digit policy', () => {
    expect(validateNewPassword({ password: 'uzunsifre2026', confirm: 'uzunsifre2026' })).toEqual({
      password: 'passwordWeak',
    });
  });
  it('requires an exact match', () => {
    expect(validateNewPassword({ password: 'Uzun-Sifre-2026', confirm: 'Uzun-Sifre-2025' })).toEqual({
      confirm: 'passwordMismatch',
    });
  });
  it('accepts a matching long password', () => {
    expect(validateNewPassword({ password: 'Uzun-Sifre-2026', confirm: 'Uzun-Sifre-2026' })).toEqual({});
  });
});

describe('changePassword', () => {
  beforeEach(() => {
    updateUser.mockReset();
    signOut.mockReset().mockResolvedValue({ error: null });
  });

  it('updates the password then revokes other sessions', async () => {
    updateUser.mockResolvedValue({ data: {}, error: null });
    expect(await changePassword('Uzun-Sifre-2026')).toEqual({ kind: 'ok' });
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' });
  });

  it('does not revoke sessions when the update failed', async () => {
    updateUser.mockResolvedValue({ data: {}, error: { code: 'weak_password', status: 422 } });
    expect(await changePassword('x')).toEqual({ kind: 'error', reason: 'weakPassword' });
    expect(signOut).not.toHaveBeenCalled();
  });

  it('maps a missing session to expired', async () => {
    updateUser.mockResolvedValue({ data: {}, error: { code: 'session_not_found', status: 403 } });
    expect(await changePassword('Uzun-Sifre-2026')).toEqual({ kind: 'expired' });
  });
});

describe('validatePasswordChange', () => {
  const NEW = 'Yeni-Sifre-2026';

  it('requires the current password when the account has one', () => {
    expect(validatePasswordChange({ current: '', password: NEW, confirm: NEW }, { requireCurrent: true })).toEqual({
      current: 'currentPasswordRequired',
    });
  });

  it('rejects a new password equal to the current one', () => {
    expect(validatePasswordChange({ current: NEW, password: NEW, confirm: NEW }, { requireCurrent: true })).toEqual({
      password: 'samePassword',
    });
  });

  it('still applies the policy and the confirmation', () => {
    expect(
      validatePasswordChange({ current: 'Eski-Sifre-1', password: 'kisa', confirm: 'kisa' }, { requireCurrent: true }),
    ).toEqual({ password: 'passwordTooShort' });
    expect(
      validatePasswordChange({ current: 'Eski-Sifre-1', password: NEW, confirm: 'baska' }, { requireCurrent: true }),
    ).toEqual({ confirm: 'passwordMismatch' });
    expect(validatePasswordChange({ current: 'Eski-Sifre-1', password: NEW, confirm: NEW }, { requireCurrent: true })).toEqual(
      {},
    );
  });

  it('does not ask for a current password on accounts without one', () => {
    expect(validatePasswordChange({ current: '', password: NEW, confirm: NEW }, { requireCurrent: false })).toEqual({});
  });
});

describe('getPasswordAccount', () => {
  beforeEach(() => getUser.mockReset());

  it('detects an email/password account', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'a@b.co', identities: [{ provider: 'email' }] } },
      error: null,
    });
    expect(await getPasswordAccount()).toEqual({
      kind: 'ok',
      account: { id: 'u1', email: 'a@b.co', hasPassword: true },
    });
  });

  it('detects a Google-only account as having no password', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: 'u2', email: 'a@b.co', identities: [{ provider: 'google' }] } },
      error: null,
    });
    expect(await getPasswordAccount()).toEqual({
      kind: 'ok',
      account: { id: 'u2', email: 'a@b.co', hasPassword: false },
    });
  });

  it('maps a missing session to expired', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthSessionMissingError', status: 400 } });
    expect(await getPasswordAccount()).toEqual({ kind: 'expired' });
  });
});

describe('verifyCurrentPassword', () => {
  const account = { id: 'u1', email: 'a@b.co', hasPassword: true };
  beforeEach(() => signInWithPassword.mockReset());

  it('signs in again as the same user with the typed password', async () => {
    signInWithPassword.mockResolvedValue({ data: { user: { id: 'u1' }, session: {} }, error: null });
    expect(await verifyCurrentPassword(account, 'Eski-Sifre-1')).toEqual({ kind: 'ok' });
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'Eski-Sifre-1' });
  });

  it('reports a wrong password', async () => {
    signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'invalid_credentials', status: 400 },
    });
    expect(await verifyCurrentPassword(account, 'yanlis')).toEqual({ kind: 'wrong' });
  });

  it('passes other failures through (rate limit)', async () => {
    signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'over_request_rate_limit', status: 429 },
    });
    expect(await verifyCurrentPassword(account, 'x')).toEqual({ kind: 'error', reason: 'rateLimited' });
  });

  it('refuses if Supabase answered with a different user', async () => {
    signInWithPassword.mockResolvedValue({ data: { user: { id: 'other' }, session: {} }, error: null });
    expect(await verifyCurrentPassword(account, 'x')).toEqual({ kind: 'error', reason: 'server' });
  });
});
