'use client';

import { useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export interface AuthUser {
  id: string;
  email: string | null;
}

export type AuthState =
  | { status: 'loading' }
  /** Supabase env vars missing: accounts show a "coming soon" state. */
  | { status: 'unavailable' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: AuthUser };

/** Current Supabase session, kept in sync across tabs and sign-in/out. */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(() =>
    isSupabaseConfigured ? { status: 'loading' } : { status: 'unavailable' },
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;

    const apply = (user: { id: string; email?: string | null } | null | undefined) => {
      if (!active) return;
      setState(user ? { status: 'signedIn', user: { id: user.id, email: user.email ?? null } } : { status: 'signedOut' });
    };

    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session?.user))
      .catch(() => apply(null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session?.user));

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}
