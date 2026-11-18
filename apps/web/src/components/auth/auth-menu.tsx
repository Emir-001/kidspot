'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { signOutQuietly } from '@/lib/auth/complete';
import { withNext } from '@/lib/auth/next-path';
import { useAuth } from './use-auth';
import { useIsAdmin } from './use-is-admin';

/**
 * Header account entry: "Sign in" when signed out (returns to the current
 * page), an avatar button with a small disclosure menu when signed in.
 * Without Supabase config the sign-in page shows "coming soon".
 */
export function AuthMenu({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).authMenu;
  const r = routes(locale);
  const auth = useAuth();
  const isAdmin = useIsAdmin(auth.status === 'signedIn' ? auth.user.id : null);
  const pathname = usePathname();
  const router = useRouter();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Close the menu on navigation (route change); intentional state sync with the URL.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOpen(false), [pathname]);

  if (auth.status !== 'signedIn') {
    const onAuthPage = pathname === r.signIn || pathname === r.signUp || pathname?.startsWith(r.authCallback);
    return (
      <Link
        href={onAuthPage ? r.signIn : withNext(r.signIn, pathname)}
        className="btn btn-ghost px-2 sm:px-3"
        aria-busy={auth.status === 'loading' || undefined}
      >
        <UserRound className="h-5 w-5 sm:hidden" aria-hidden="true" />
        <span className="max-sm:sr-only">{t.signIn}</span>
      </Link>
    );
  }

  const email = auth.user.email ?? '';
  const initial = (email.trim()[0] ?? '?').toLocaleUpperCase(locale === 'tr' ? 'tr-TR' : 'en');

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="grid h-11 w-11 place-items-center rounded-full"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t.menuLabel(email || t.fallbackName)}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-semibold text-on-primary"
          aria-hidden="true"
        >
          {initial}
        </span>
      </button>
      <div
        id={menuId}
        hidden={!open}
        className="ks-popover absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-lg"
      >
        {email && <p className="truncate px-3 py-2 text-sm text-ink-muted">{email}</p>}
        <ul>
          <li>
            <Link href={r.account} className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-surface-muted">
              <UserRound className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              {t.account}
            </Link>
          </li>
          {isAdmin && (
            <li>
              <Link href={r.admin} className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-surface-muted">
                <ShieldCheck className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                {t.admin}
              </Link>
            </li>
          )}
          <li>
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left font-medium hover:bg-surface-muted"
              onClick={async () => {
                setOpen(false);
                await signOutQuietly();
                router.refresh();
              }}
            >
              <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              {t.signOut}
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
