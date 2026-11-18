import { describe, expect, it } from 'vitest';
import type { AdminReport } from './admin-api';
import {
  adminGate,
  buildAdminQuery,
  decrement,
  localizeTargetUrl,
  defaultStatus,
  parseAdminQuery,
  removeItem,
  restoreItem,
  safeHref,
  sortReports,
} from './admin-state';

const params = (query: string) => new URLSearchParams(query);

describe('tab <-> URL', () => {
  it('defaults to the pending review list', () => {
    expect(parseAdminQuery(params(''))).toEqual({ tab: 'reviews', status: 'pending', page: 1 });
    expect(buildAdminQuery({ tab: 'reviews', status: 'pending', page: 1 })).toBe('');
  });

  it('reads tab, status and page from ?sekme=&durum=&sayfa=', () => {
    expect(parseAdminQuery(params('sekme=sikayetler&durum=resolved&sayfa=3'))).toEqual({
      tab: 'reports',
      status: 'resolved',
      page: 3,
    });
  });

  it('ignores unknown tabs, statuses of another tab and bad pages', () => {
    expect(parseAdminQuery(params('sekme=nope'))).toMatchObject({ tab: 'reviews' });
    // "open" belongs to reports, not photos.
    expect(parseAdminQuery(params('sekme=fotograflar&durum=open'))).toEqual({ tab: 'photos', status: 'pending', page: 1 });
    for (const bad of ['0', '-2', '1.5', 'abc', '99999999']) {
      expect(parseAdminQuery(params(`sayfa=${bad}`)).page).toBe(1);
    }
  });

  it('round-trips every tab and status', () => {
    for (const tab of ['reviews', 'photos', 'venues', 'reports'] as const) {
      for (const status of [defaultStatus(tab), 'rejected', 'suspended', 'resolved']) {
        const parsed = parseAdminQuery(params(buildAdminQuery({ tab, status, page: 2 })));
        expect(parsed.tab).toBe(tab);
        expect(parsed.page).toBe(2);
        // Statuses that do not exist for the tab fall back to its default.
        expect([status, defaultStatus(tab)]).toContain(parsed.status);
      }
    }
  });

  it('omits defaults but keeps the tab when another list is selected', () => {
    expect(buildAdminQuery({ tab: 'venues', status: 'pending', page: 1 })).toBe('?sekme=mekanlar');
    expect(buildAdminQuery({ tab: 'venues', status: 'suspended', page: 2 })).toBe('?sekme=mekanlar&durum=suspended&sayfa=2');
    expect(buildAdminQuery({ tab: 'reviews', status: 'rejected', page: 1 })).toBe('?sekme=yorumlar&durum=rejected');
  });
});

describe('optimistic removal and rollback', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('removes a row and remembers where it was', () => {
    const { list, removal } = removeItem(rows, 'b');
    expect(list.map((x) => x.id)).toEqual(['a', 'c']);
    expect(removal).toEqual({ item: { id: 'b' }, index: 1 });
  });

  it('puts the row back at its old position when the request fails', () => {
    const { list, removal } = removeItem(rows, 'b');
    expect(restoreItem(list, removal!).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('restores correctly after other rows were removed meanwhile', () => {
    const first = removeItem(rows, 'a');
    const second = removeItem(first.list, 'c');
    expect(restoreItem(second.list, first.removal!).map((x) => x.id)).toEqual(['a', 'b']);
    expect(restoreItem(second.list, second.removal!).map((x) => x.id)).toEqual(['b', 'c']);
  });

  it('never duplicates a row and ignores unknown ids', () => {
    const { removal } = removeItem(rows, 'b');
    expect(restoreItem(rows, removal!)).toBe(rows);
    expect(removeItem(rows, 'zzz')).toEqual({ list: rows, removal: null });
  });

  it('keeps counters at zero or above', () => {
    expect(decrement(3)).toBe(2);
    expect(decrement(0)).toBe(0);
  });
});

describe('adminGate (who sees the console)', () => {
  const ready = (role: string) => ({ kind: 'ready', role }) as const;

  it('lets only admins in', () => {
    expect(adminGate({ auth: 'signedIn', me: ready('admin') })).toBe('allow');
  });

  it.each(['parent', 'venue_owner', ''])('answers 404 for role %j', (role) => {
    expect(adminGate({ auth: 'signedIn', me: ready(role) })).toBe('notFound');
  });

  it('answers 404 when accounts are not configured or the profile does not exist', () => {
    expect(adminGate({ auth: 'unavailable', me: { kind: 'loading' } })).toBe('notFound');
    expect(adminGate({ auth: 'signedIn', me: { kind: 'error', reason: 'notFound' } })).toBe('notFound');
    expect(adminGate({ auth: 'signedIn', me: { kind: 'error', reason: 'profileIncomplete' } })).toBe('notFound');
  });

  it('sends visitors without a session to sign-in, not to a 404', () => {
    expect(adminGate({ auth: 'signedOut', me: { kind: 'loading' } })).toBe('signIn');
    expect(adminGate({ auth: 'signedIn', me: { kind: 'error', reason: 'unauthenticated' } })).toBe('signIn');
  });

  it('waits while loading and offers a retry on transient failures', () => {
    expect(adminGate({ auth: 'loading', me: { kind: 'loading' } })).toBe('loading');
    expect(adminGate({ auth: 'signedIn', me: { kind: 'loading' } })).toBe('loading');
    for (const reason of ['network', 'server', 'rateLimited'] as const) {
      expect(adminGate({ auth: 'signedIn', me: { kind: 'error', reason } })).toBe('error');
    }
  });
});

describe('reports', () => {
  const report = (id: string, reason: AdminReport['reason']): AdminReport => ({
    id,
    targetType: 'review',
    targetId: id,
    reason,
    details: null,
    status: 'open',
    reporterId: 'u',
    createdAt: '2026-01-01T00:00:00Z',
    target: null,
  });

  it('lists child-safety reports first and keeps the rest in API order', () => {
    const sorted = sortReports([report('1', 'spam'), report('2', 'child_safety'), report('3', 'other'), report('4', 'child_safety')]);
    expect(sorted.map((r) => r.id)).toEqual(['2', '4', '1', '3']);
  });

  it('only links to same-site paths and http(s) URLs', () => {
    expect(safeHref('/mekan/x')).toBe('/mekan/x');
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    for (const bad of ['javascript:alert(1)', '//evil.test', '/\\evil', 'data:text/html,x', '', null, undefined]) {
      expect(safeHref(bad)).toBeNull();
    }
  });

  it('maps venue target links to the English route', () => {
    expect(localizeTargetUrl('/mekan/pati-bahce', 'en')).toBe('/en/venue/pati-bahce');
    expect(localizeTargetUrl('/mekan/pati-bahce', 'tr')).toBe('/mekan/pati-bahce');
    expect(localizeTargetUrl('https://x.test/photo.jpg', 'en')).toBe('https://x.test/photo.jpg');
    expect(localizeTargetUrl(null, 'en')).toBeNull();
  });
});
