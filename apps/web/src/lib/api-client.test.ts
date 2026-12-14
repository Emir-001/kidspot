import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiGet } from './api-client';

function sentHeaders(fetchMock: ReturnType<typeof vi.fn>): Record<string, string> {
  const init = fetchMock.mock.calls[0][1] as RequestInit;
  return init.headers as Record<string, string>;
}

describe('apiGet internal API key header', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('sends x-internal-api-key when INTERNAL_API_KEY is set', async () => {
    vi.stubEnv('INTERNAL_API_KEY', 'test-internal-key-0123456789abcdef');
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiGet('/health')).resolves.toEqual({ ok: true });

    expect(sentHeaders(fetchMock)).toEqual({
      Accept: 'application/json',
      'x-internal-api-key': 'test-internal-key-0123456789abcdef',
    });
  });

  it('omits the header when INTERNAL_API_KEY is unset or empty', async () => {
    for (const value of [undefined, '']) {
      vi.stubEnv('INTERNAL_API_KEY', value);
      const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
      vi.stubGlobal('fetch', fetchMock);

      await apiGet('/health');

      expect(sentHeaders(fetchMock)).toEqual({ Accept: 'application/json' });
    }
  });
});
