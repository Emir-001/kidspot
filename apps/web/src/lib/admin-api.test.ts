import { describe, expect, it, vi } from 'vitest';
import { adminApi, adminErrorKind, adminRequest, AdminApiError } from './admin-api';

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

describe('adminErrorKind', () => {
  it.each([
    [403, 'admin_required', 'forbidden'],
    [403, undefined, 'forbidden'],
    [401, undefined, 'unauthenticated'],
    [404, undefined, 'notFound'],
    [409, undefined, 'conflict'],
    [400, undefined, 'invalid'],
    [422, undefined, 'invalid'],
    [429, undefined, 'rateLimited'],
    [500, undefined, 'server'],
    [503, undefined, 'server'],
  ] as const)('maps %s (%s) to %s', (status, code, kind) => {
    expect(adminErrorKind(status, code)).toBe(kind);
  });
});

describe('adminRequest', () => {
  it('sends the bearer token and only the filled query params', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { items: [] }));
    await adminRequest('/admin/reviews', { token: 'tok', params: { status: 'pending', page: 2, limit: undefined }, fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/admin\/reviews\?status=pending&page=2$/);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('fails with unauthenticated before any request when there is no session', async () => {
    const fetchImpl = vi.fn();
    await expect(adminRequest('/admin/reviews', { token: null, fetchImpl })).rejects.toMatchObject({ kind: 'unauthenticated' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('turns admin_required into a forbidden error with the API code', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(403, { code: 'admin_required' }));
    const error = await adminRequest('/admin/reviews', { token: 't', fetchImpl }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AdminApiError);
    expect(error).toMatchObject({ kind: 'forbidden', status: 403, code: 'admin_required' });
  });

  it('maps 429 and non-JSON error bodies', async () => {
    const limited = vi.fn().mockResolvedValue(jsonResponse(429, { message: 'slow down' }));
    await expect(adminRequest('/x', { token: 't', fetchImpl: limited })).rejects.toMatchObject({ kind: 'rateLimited' });
    const html = vi.fn().mockResolvedValue(new Response('<html>', { status: 502 }));
    await expect(adminRequest('/x', { token: 't', fetchImpl: html })).rejects.toMatchObject({ kind: 'server', status: 502 });
  });

  it('maps a network failure', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('failed to fetch'));
    await expect(adminRequest('/x', { token: 't', fetchImpl })).rejects.toMatchObject({ kind: 'network', status: 0 });
  });

  it('posts a JSON body', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'r1' }));
    await adminRequest('/admin/reviews/r1/decision', {
      method: 'POST',
      body: { decision: 'reject', note: 'spam link' },
      token: 't',
      fetchImpl,
    });
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ decision: 'reject', note: 'spam link' });
  });
});

describe('adminApi', () => {
  it('exposes one call per contract endpoint', () => {
    for (const name of ['summary', 'reviews', 'decideReview', 'photos', 'decidePhoto', 'venues', 'decideVenue', 'reports', 'resolveReport'] as const) {
      expect(typeof adminApi[name]).toBe('function');
    }
  });
});
