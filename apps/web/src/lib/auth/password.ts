import { getSupabaseBrowserClient } from '../supabase/client';
import { mapAuthError, type AuthFormError } from './supabase-errors';
import { passwordRuleError } from './password-rules';

export interface NewPasswordValues {
  password: string;
  confirm: string;
}
export type NewPasswordErrors = {
  password?: 'passwordRequired' | 'passwordTooShort' | 'passwordWeak';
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

export type PasswordChangeOutcome =
  | { kind: 'ok' }
  /** No (or an expired) session: the reset link is stale. */
  | { kind: 'expired' }
  | { kind: 'error'; reason: AuthFormError };

const SESSION_CODES = new Set(['session_not_found', 'session_expired', 'refresh_token_not_found', 'no_authorization']);

/**
 * `auth.updateUser({ password })` for the signed-in (or recovery) session.
 * Supabase does not ask for the current password here. On success the other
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
