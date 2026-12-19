'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Compass, House, Map as MapIcon, UserRound, type LucideIcon } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { withNext } from '@/lib/auth/next-path';
import { exploreViewHref, parseFilters, parseView, type ExploreView } from '@/lib/filters';
import { useAuth } from './auth/use-auth';

export type BottomTab = 'home' | 'explore' | 'map' | 'account';

/**
 * Which tab is current for a pathname (+ explore view). Venue pages count as
 * "explore" (you got there by browsing); every account/auth page counts as
 * "account". Anything else (legal pages, city landing pages) has no tab.
 */
export function activeBottomTab(pathname: string | null, view: ExploreView, locale: Locale): BottomTab | null {
  if (!pathname) return null;
  const r = routes(locale);
  if (pathname === r.home) return 'home';
  if (pathname === r.explore) return view === 'map' ? 'map' : 'explore';
  if (pathname.startsWith(`${r.venue('')}`)) return 'explore';
  const accountPages = [r.account, r.signIn, r.signUp, r.forgotPassword, r.resetPassword, r.admin, r.authCallback, r.addVenue];
  if (accountPages.includes(pathname)) return 'account';
  return null;
}

interface TabItem {
  key: BottomTab;
  href: string;
  label: string;
  Icon: LucideIcon;
}

function BottomNavBar({ locale, searchParams }: { locale: Locale; searchParams: URLSearchParams | null }) {
  const t = getDictionary(locale).nav.bottom;
  const r = routes(locale);
  const pathname = usePathname();
  const auth = useAuth();

  const onExplore = pathname === r.explore;
  const view = onExplore && searchParams ? parseView(searchParams) : 'list';
  const active = activeBottomTab(pathname, view, locale);
  // On the explore page the Explore/Map tabs switch views and keep the current filters.
  const filters = onExplore && searchParams ? parseFilters(searchParams) : {};

  const items: TabItem[] = [
    { key: 'home', href: r.home, label: t.home, Icon: House },
    { key: 'explore', href: exploreViewHref(filters, locale, 'list'), label: t.explore, Icon: Compass },
    { key: 'map', href: exploreViewHref(filters, locale, 'map'), label: t.map, Icon: MapIcon },
    {
      key: 'account',
      // Signed out (or still checking): sign in, then land on the account page.
      href: auth.status === 'signedIn' ? r.account : withNext(r.signIn, r.account),
      label: t.account,
      Icon: UserRound,
    },
  ];

  return (
    <nav
      aria-label={t.label}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-surface/85 md:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-4 px-[max(0.25rem,env(safe-area-inset-left))]">
        {items.map(({ key, href, label, Icon }) => {
          const current = active === key;
          return (
            <li key={key} className="flex">
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                data-active={current || undefined}
                className={`ks-tab flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium focus-visible:outline-offset-[-3px] ${
                  current ? 'text-primary' : 'text-ink-muted'
                }`}
              >
                <span
                  className={`ks-tab-pill grid h-8 w-14 place-items-center rounded-full ${current ? 'bg-primary-soft' : ''}`}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" strokeWidth={current ? 2.4 : 2} />
                </span>
                <span className={current ? 'font-semibold' : undefined}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function BottomNavWithParams({ locale }: { locale: Locale }) {
  const searchParams = useSearchParams();
  return <BottomNavBar locale={locale} searchParams={new URLSearchParams(searchParams.toString())} />;
}

/**
 * Mobile-only tab bar (hidden from `md` up, where the header has room for
 * everything). Reading the query string needs a Suspense boundary on static
 * pages; the fallback is the same bar without the explore view, so there is
 * no layout shift.
 */
export function BottomNav({ locale }: { locale: Locale }) {
  return (
    <Suspense fallback={<BottomNavBar locale={locale} searchParams={null} />}>
      <BottomNavWithParams locale={locale} />
    </Suspense>
  );
}
