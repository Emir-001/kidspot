import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

/**
 * Server-side session check for the proxy: refreshes an expiring session
 * (writing the new cookies to the response) and reports whether a user is
 * signed in. Without Supabase env vars it is a no-op (`user: null`).
 */
export async function updateSession(
  request: NextRequest,
): Promise<{ response: NextResponse; userId: string | null; configured: boolean }> {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return { response, userId: null, configured: false };

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  try {
    const { data } = await supabase.auth.getClaims();
    return { response, userId: (data?.claims?.sub as string | undefined) ?? null, configured: true };
  } catch {
    // Auth server unreachable: let the page decide (it shows its own error state).
    return { response, userId: null, configured: false };
  }
}
