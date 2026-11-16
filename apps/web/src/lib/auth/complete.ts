'use client';

/**
 * What happens right after a Supabase session exists (sign-up without email
 * confirmation, the email-link callback, or a password sign-in):
 *
 *  1. A sign-up started in this browser left its sync body in localStorage →
 *     `POST /auth/sync` with it.
 *  2. Otherwise `GET /users/me`; `404 profile_incomplete` → onboarding form.
 *  3. `403 age_restricted` (under 18) → sign out; nothing is kept locally.
 */
import type { User } from '@kidspot/shared-types';
import { AccountApiError, accountApi, type AccountErrorKind } from '../account-api';
import { getSupabaseBrowserClient } from '../supabase/client';
import { clearPendingSignUp, readPendingSignUp, type AuthSyncBody } from './signup';

export type AuthOutcome =
  | { kind: 'ready'; user: User }
  | { kind: 'onboarding' }
  | { kind: 'ageRestricted' }
  | { kind: 'signedOut' }
  | { kind: 'error'; reason: AccountErrorKind };

/** `scope: 'local'` only clears this browser (e.g. the auth user was already deleted server-side). */
export async function signOutQuietly(scope: 'global' | 'local' = 'global'): Promise<void> {
  try {
    await getSupabaseBrowserClient()?.auth.signOut({ scope });
  } catch {
    // The local session is cleared even if the server call fails.
  }
}

/** `POST /auth/sync`; a 403 `age_restricted` signs the user out. */
export async function syncProfile(body: AuthSyncBody): Promise<AuthOutcome> {
  try {
    const user = await accountApi.sync(body);
    clearPendingSignUp();
    return { kind: 'ready', user };
  } catch (error) {
    const kind = error instanceof AccountApiError ? error.kind : 'server';
    if (kind === 'ageRestricted') {
      clearPendingSignUp();
      // The API has already deleted the auth user.
      await signOutQuietly('local');
      return { kind: 'ageRestricted' };
    }
    return { kind: 'error', reason: kind };
  }
}

export async function completeAuth(): Promise<AuthOutcome> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { kind: 'signedOut' };
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return { kind: 'signedOut' };

  const pending = readPendingSignUp(session.user.email);
  if (pending) return syncProfile(pending);

  try {
    const user = await accountApi.me();
    if (user.onboarded === false) return { kind: 'onboarding' };
    return { kind: 'ready', user };
  } catch (error) {
    const kind = error instanceof AccountApiError ? error.kind : 'server';
    if (kind === 'profileIncomplete' || kind === 'notFound') return { kind: 'onboarding' };
    if (kind === 'ageRestricted') {
      await signOutQuietly();
      return { kind: 'ageRestricted' };
    }
    if (kind === 'unauthenticated') return { kind: 'signedOut' };
    return { kind: 'error', reason: kind };
  }
}
