/**
 * Pure helpers of the moderation console: tab/status/page <-> URL query,
 * optimistic list updates with rollback, the admin access decision and report
 * ordering. Kept free of React so they are unit-testable.
 */
import type { AccountErrorKind } from './account-api';
import type { AdminReport } from './admin-api';

export const ADMIN_TABS = ['reviews', 'photos', 'venues', 'reports'] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];

/** Statuses accepted by each list endpoint; the first one is the default filter. */
export const TAB_STATUSES = {
  reviews: ['pending', 'published', 'rejected'],
  photos: ['pending', 'approved', 'rejected'],
  venues: ['pending', 'published', 'suspended', 'draft'],
  reports: ['open', 'resolved', 'dismissed'],
} as const satisfies Record<AdminTab, readonly string[]>;

export const DEFAULT_TAB: AdminTab = 'reviews';

/** Turkish tab slugs used in `?sekme=` (also on the English page, so links are shareable). */
const TAB_SLUGS: Record<AdminTab, string> = {
  reviews: 'yorumlar',
  photos: 'fotograflar',
  venues: 'mekanlar',
  reports: 'sikayetler',
};

export function statusesOf(tab: AdminTab): readonly string[] {
  return TAB_STATUSES[tab];
}

export function defaultStatus(tab: AdminTab): string {
  return TAB_STATUSES[tab][0];
}

export interface AdminQuery {
  tab: AdminTab;
  status: string;
  page: number;
}

/** Reads `?sekme=&durum=&sayfa=`; anything unknown falls back to defaults. */
export function parseAdminQuery(params: { get(name: string): string | null }): AdminQuery {
  const slug = params.get('sekme');
  const tab = ADMIN_TABS.find((t) => TAB_SLUGS[t] === slug) ?? DEFAULT_TAB;
  const rawStatus = params.get('durum');
  const status = rawStatus && statusesOf(tab).includes(rawStatus) ? rawStatus : defaultStatus(tab);
  const rawPage = Number(params.get('sayfa'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 10_000 ? rawPage : 1;
  return { tab, status, page };
}

/** Query string (with leading `?`, or `''`) for a console state; defaults are omitted. */
export function buildAdminQuery({ tab, status, page }: AdminQuery): string {
  const query = new URLSearchParams();
  if (tab !== DEFAULT_TAB || status !== defaultStatus(tab) || page > 1) query.set('sekme', TAB_SLUGS[tab]);
  if (status !== defaultStatus(tab)) query.set('durum', status);
  if (page > 1) query.set('sayfa', String(page));
  const value = query.toString();
  return value ? `?${value}` : '';
}

// --- Optimistic updates --------------------------------------------------------

export interface Removal<T> {
  item: T;
  index: number;
}

/** Drops `id` from `list`. Returns the same list when the id is not present. */
export function removeItem<T extends { id: string }>(list: T[], id: string): { list: T[]; removal: Removal<T> | null } {
  const index = list.findIndex((x) => x.id === id);
  if (index === -1) return { list, removal: null };
  return { list: [...list.slice(0, index), ...list.slice(index + 1)], removal: { item: list[index], index } };
}

/** Undoes a `removeItem` at its original position (no duplicates if it is already back). */
export function restoreItem<T extends { id: string }>(list: T[], removal: Removal<T>): T[] {
  if (list.some((x) => x.id === removal.item.id)) return list;
  const at = Math.min(removal.index, list.length);
  return [...list.slice(0, at), removal.item, ...list.slice(at)];
}

/** Counter after an item left a list; never below zero. */
export function decrement(value: number): number {
  return Math.max(0, value - 1);
}

// --- Access decision -----------------------------------------------------------

export type GateDecision = 'loading' | 'signIn' | 'notFound' | 'allow' | 'error';

export type GateInput = {
  auth: 'loading' | 'unavailable' | 'signedOut' | 'signedIn';
  me: { kind: 'loading' } | { kind: 'ready'; role: string } | { kind: 'error'; reason: AccountErrorKind };
};

/**
 * Who may see the console. Everyone who is not an admin gets a 404 (never a
 * "forbidden" page, so the console's existence is not revealed); only a
 * missing session goes to sign-in and transient failures offer a retry.
 */
export function adminGate({ auth, me }: GateInput): GateDecision {
  if (auth === 'unavailable') return 'notFound';
  if (auth === 'signedOut') return 'signIn';
  if (auth === 'loading' || me.kind === 'loading') return 'loading';
  if (me.kind === 'ready') return me.role === 'admin' ? 'allow' : 'notFound';
  if (me.reason === 'unauthenticated') return 'signIn';
  if (me.reason === 'network' || me.reason === 'server' || me.reason === 'rateLimited') return 'error';
  return 'notFound';
}

// --- Reports ---------------------------------------------------------------------

/** Child-safety reports first; otherwise the API order (newest first) is kept. */
export function sortReports(reports: AdminReport[]): AdminReport[] {
  return [...reports].sort((a, b) => Number(b.reason === 'child_safety') - Number(a.reason === 'child_safety'));
}

/** API-provided links are rendered only when same-site relative or http(s). */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

/** Report target links come as Turkish paths (`/mekan/<slug>`); English pages use `/en/venue/<slug>`. */
export function localizeTargetUrl(url: string | null | undefined, locale: 'tr' | 'en'): string | null {
  const href = safeHref(url);
  if (!href || locale === 'tr') return href;
  const match = /^\/mekan\/([^/?#]+)/.exec(href);
  return match ? `/en/venue/${match[1]}` : href;
}
