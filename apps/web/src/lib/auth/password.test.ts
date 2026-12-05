import { beforeEach, describe, expect, it, vi } from 'vitest';

const updateUser = vi.fn();
const signOut = vi.fn();
vi.mock('../supabase/client', () => ({
  getSupabaseBrowserClient: () => ({ auth: { updateUser, signOut } }),
}));

import { changePassword, validateNewPassword } from './password';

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
