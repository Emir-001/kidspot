import { NextResponse, type NextRequest } from 'next/server';
import { localeOfPath, routes } from '@/i18n/routes';
import { withNext } from '@/lib/auth/next-path';
import { updateSession } from '@/lib/supabase/server';

/**
 * Account, admin and venue-owner (add/edit venue) pages only: refresh the Supabase session cookies and send signed-out
 * visitors to sign-in (an optimistic check; the API enforces auth itself).
 * Public, statically cached pages never run through here.
 */
export async function proxy(request: NextRequest) {
  const { response, userId, configured } = await updateSession(request);
  if (configured && !userId) {
    const locale = localeOfPath(request.nextUrl.pathname);
    const target = withNext(routes(locale).signIn, request.nextUrl.pathname);
    return NextResponse.redirect(new URL(target, request.url));
  }
  return response;
}

export const config = {
  matcher: [
    '/hesap',
    '/en/account',
    '/yonetim',
    '/en/admin',
    '/mekan-ekle',
    '/en/add-venue',
    '/mekan/:slug/duzenle',
    '/en/venue/:slug/edit',
  ],
};
