import { describe, expect, it, vi } from 'vitest';
import { MIN_FILL_MS, buildWaitlistRequest, isLikelyBot, submitWaitlist, validateWaitlist } from './waitlist';

describe('validateWaitlist', () => {
  it('accepts a valid email with consent', () => {
    expect(validateWaitlist({ email: '  ebeveyn@ornek.com ', consent: true })).toEqual({});
  });

  it('requires an email', () => {
    expect(validateWaitlist({ email: '   ', consent: true })).toEqual({ email: 'emailRequired' });
  });

  it.each(['ebeveyn', 'ebeveyn@', '@ornek.com', 'ebeveyn@ornek', 'ebe veyn@ornek.com', 'a@b..com'])(
    'rejects malformed email %s',
    (email) => {
      expect(validateWaitlist({ email, consent: true }).email).toBe('emailInvalid');
    },
  );

  it('requires explicit consent (unchecked box is an error)', () => {
    expect(validateWaitlist({ email: 'ebeveyn@ornek.com', consent: false })).toEqual({
      consent: 'consentRequired',
    });
  });

  it('reports both errors at once', () => {
    expect(validateWaitlist({ email: '', consent: false })).toEqual({
      email: 'emailRequired',
      consent: 'consentRequired',
    });
  });
});

describe('buildWaitlistRequest', () => {
  it('trims input, omits an empty city and always sends consent: true', () => {
    expect(buildWaitlistRequest({ email: ' a@b.co ', city: '', consent: true }, 'tr')).toEqual({
      email: 'a@b.co',
      locale: 'tr',
      consent: true,
    });
    expect(buildWaitlistRequest({ email: 'a@b.co', city: 'Izmir', consent: true }, 'tr').city).toBe('Izmir');
  });
});

describe('submitWaitlist', () => {
  const values = { email: 'a@b.co', city: 'Istanbul', consent: true };
  const respond = (status: number) => vi.fn().mockResolvedValue(new Response(null, { status }));

  it('POSTs JSON to /waitlist', async () => {
    const fetchMock = respond(201);
    await submitWaitlist(values, 'tr', fetchMock);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/waitlist$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.co', city: 'Istanbul', locale: 'tr', consent: true });
  });

  it.each([
    [201, { ok: true, alreadyRegistered: false }],
    [409, { ok: true, alreadyRegistered: true }],
    [400, { ok: false, reason: 'invalid' }],
    [429, { ok: false, reason: 'rateLimited' }],
    [503, { ok: false, reason: 'server' }],
  ])('maps HTTP %i', async (status, expected) => {
    expect(await submitWaitlist(values, 'tr', respond(status))).toEqual(expected);
  });

  it('maps network failures', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await submitWaitlist(values, 'tr', fetchMock)).toEqual({ ok: false, reason: 'network' });
  });
});

describe('isLikelyBot', () => {
  it('lets a human pass: empty honeypot and enough time', () => {
    expect(isLikelyBot({ honeypot: '', elapsedMs: MIN_FILL_MS })).toBe(false);
  });

  it('flags a filled honeypot', () => {
    expect(isLikelyBot({ honeypot: 'http://spam', elapsedMs: 60_000 })).toBe(true);
  });

  it('flags a submit faster than the minimum fill time', () => {
    expect(isLikelyBot({ honeypot: '', elapsedMs: MIN_FILL_MS - 1 })).toBe(true);
  });

  it('honours a custom minimum', () => {
    expect(isLikelyBot({ honeypot: '', elapsedMs: 10 }, 0)).toBe(false);
  });
});
