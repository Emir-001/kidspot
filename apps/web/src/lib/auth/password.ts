import { getSupabaseBrowserClient } from '../supabase/client';
import { mapAuthError, type AuthFormError } from './supabase-errors';
import { passwordRuleError } from './password-rules';

const SESSION_CODES = new Set(['session_not_found', 'session_expired', 'refresh_token_not_found', 'no_authorization']);

export interface NewPasswordValues {
  password: string;
  confirm: string;
}
export type NewPasswordErrors = {
  /** `weakPassword` / `samePassword` also come back from Supabase on update. */
  password?: 'passwordRequired' | 'passwordTooShort' | 'passwordWeak' | 'weakPassword' | 'samePassword';
  confirm?: 'confirmRequired' | 'passwordMismatch';
};

/** Password reset / change: the server's password policy plus an exact-match confirmation. */
export function validateNewPassword({ password, confirm }: NewPasswordValues): NewPasswordErrors {
  const errors: NewPasswordErrors = {};
  if (password === '') errors.password = 'passwordRequired';
  else {
    const passwordError = passwordRuleError(password);
    if (passwordError) errors.password = passwordError;
  }
  if (confirm === '') errors.confirm = 'confirmRequired';
  else if (!errors.password && confirm !== password) errors.confirm = 'passwordMismatch';
  return errors;
}

export interface ChangePasswordValues extends NewPasswordValues {
  current: string;
}
export type ChangePasswordErrors = NewPasswordErrors & {
  current?: 'currentPasswordRequired' | 'currentPasswordWrong';
};

/**
 * Signed-in "change password": the current password (when the account has one),
 * the new-password policy, and the new one must differ from the current one.
 */
export function validatePasswordChange(
  values: ChangePasswordValues,
  { requireCurrent }: { requireCurrent: boolean },
): ChangePasswordErrors {
  const errors: ChangePasswordErrors = validateNewPassword(values);
  if (!requireCurrent) return errors;
  if (values.current === '') errors.current = 'currentPasswordRequired';
  else if (!errors.password && values.password === values.current) {
    errors.password = 'samePassword';
    delete errors.confirm;
  }
  return errors;
}

/** Who is changing the password, read from Supabase Auth (not the local cookie). */
export interface PasswordAccount {
  id: string;
  email: string | null;
  /**
   * `false` for accounts created with Google / Apple that never set a password:
   * there is no current password to ask for, the form sets the first one.
   */
  hasPassword: boolean;
}

export type PasswordAccountOutcome = { kind: 'ok'; account: PasswordAccount } | { kind: 'expired' } | { kind: 'error' };

interface IdentityLike {
  provider?: string;
}

export async function getPasswordAccount(): Promise<PasswordAccountOutcome> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { kind: 'error' };
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      const e = (error ?? {}) as { code?: string; name?: string; status?: number };
      if (!error || (e.code && SESSION_CODES.has(e.code)) || e.name === 'AuthSessionMissingError' || e.status === 401) {
        return { kind: 'expired' };
      }
      return { kind: 'error' };
    }
    const user = data.user;
    const identities = (user.identities ?? []) as IdentityLike[];
    return {
      kind: 'ok',
      account: {
        id: user.id,
        email: user.email ?? null,
        hasPassword: Boolean(user.email) && identities.some((identity) => identity.provider === 'email'),
      },
    };
  } catch {
    return { kind: 'error' };
  }
}

export type VerifyCurrentOutcome = { kind: 'ok' } | { kind: 'wrong' } | { kind: 'error'; reason: AuthFormError };

/**
 * Re-authenticates the signed-in user with the password they typed
 * (`signInWithPassword` with their own email). On success Supabase issues a
 * fresh session for the same user, so nobody is signed out; the old session is
 * revoked together with the other devices once the password is changed.
 */
export async function verifyCurrentPassword(account: PasswordAccount, current: string): Promise<VerifyCurrentOutcome> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase || !account.email) return { kind: 'error', reason: 'server' };
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email: account.email, password: current });
    if (error) {
      const reason = mapAuthError(error);
      return reason === 'invalidCredentials' ? { kind: 'wrong' } : { kind: 'error', reason };
    }
    // Same email means same user; refuse to go on if that ever does not hold.
    if (data.user?.id !== account.id) return { kind: 'error', reason: 'server' };
    return { kind: 'ok' };
  } catch (error) {
    return { kind: 'error', reason: mapAuthError(error) };
  }
}

export type PasswordChangeOutcome =
  | { kind: 'ok' }
  /** No (or an expired) session: the reset link is stale. */
  | { kind: 'expired' }
  | { kind: 'error'; reason: AuthFormError };

/**
 * `auth.updateUser({ password })` for the signed-in (or recovery) session.
 * Supabase does not ask for the current password here (`secure_password_change`
 * is off), so the account page calls `verifyCurrentPassword` first. On success the other
 * devices' sessions are revoked (best effort; this one stays signed in).
 */
export async function changePassword(password: string): Promise<PasswordChangeOutcome> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { kind: 'error', reason: 'server' };
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      const e = error as { code?: string; name?: string };
      if ((e.code && SESSION_CODES.has(e.code)) || e.name === 'AuthSessionMissingError') return { kind: 'expired' };
      return { kind: 'error', reason: mapAuthError(error) };
    }
  } catch (error) {
    return { kind: 'error', reason: mapAuthError(error) };
  }
  try {
    await supabase.auth.signOut({ scope: 'others' });
  } catch {
    // Best effort: the password is already changed.
  }
  return { kind: 'ok' };
}
