jest.mock('@sentry/node', () => {
  const scope = { setTag: jest.fn(), setUser: jest.fn() };
  return {
    init: jest.fn(),
    captureException: jest.fn(),
    withScope: jest.fn((fn: (s: typeof scope) => void) => fn(scope)),
    __scope: scope,
  };
});

import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { captureServerError, initSentry, scrubEvent, sentryOptions } from './sentry';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const scope = (Sentry as any).__scope as { setTag: jest.Mock; setUser: jest.Mock };

beforeEach(() => jest.clearAllMocks());

describe('initSentry', () => {
  it('SENTRY_DSN yoksa init cagrilmaz', () => {
    expect(initSentry({ NODE_ENV: 'production' })).toBe(false);
    expect(initSentry({ SENTRY_DSN: '   ' })).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('DSN varsa varsayilanlarla init edilir', () => {
    expect(initSentry({ SENTRY_DSN: 'http://public@127.0.0.1:1/1', NODE_ENV: 'staging' })).toBe(true);
    const options = (Sentry.init as jest.Mock).mock.calls[0][0];
    expect(options).toMatchObject({
      dsn: 'http://public@127.0.0.1:1/1',
      environment: 'staging',
      tracesSampleRate: 0,
    });
    expect(options.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
    expect(options.beforeSend).toBe(scrubEvent);
  });

  it('SENTRY_ENVIRONMENT ve SENTRY_TRACES_SAMPLE_RATE okunur', () => {
    const options = sentryOptions({
      SENTRY_DSN: 'http://public@127.0.0.1:1/1',
      SENTRY_ENVIRONMENT: 'prod-eu',
      SENTRY_TRACES_SAMPLE_RATE: '0.25',
    });
    expect(options).toMatchObject({ environment: 'prod-eu', tracesSampleRate: 0.25 });
  });
});

describe('scrubEvent (beforeSend)', () => {
  it('header, cookie, govde, query ve breadcrumb temizlenir', () => {
    const event: any = {
      request: {
        method: 'POST',
        url: 'http://api/api/v1/search?lat=41&lng=29&email=a@b.com',
        headers: { authorization: 'Bearer x', cookie: 'sid=1' },
        cookies: { sid: '1' },
        data: { email: 'a@b.com', password: 'p' },
        query_string: 'lat=41&lng=29',
      },
      user: { id: USER_ID, email: 'a@b.com', ip_address: '1.2.3.4' },
      breadcrumbs: [{ message: 'user a@b.com did something' }],
      exception: { values: [{ type: 'Error', value: 'duplicate key for a@b.com' }] },
    };
    const out = scrubEvent(event, { originalException: new Error('boom') }) as any;
    expect(out.request).toEqual({ method: 'POST', url: 'http://api/api/v1/search' });
    expect(out.user).toEqual({ id: USER_ID });
    expect(out.breadcrumbs).toBeUndefined();
    expect(out.exception.values[0].value).toBe('duplicate key for [email]');
    expect(JSON.stringify(out)).not.toMatch(/a@b\.com|Bearer|sid=|lat=41/);
  });

  it('UUID olmayan user id atilir', () => {
    const out = scrubEvent({ user: { id: 'a@b.com' } } as any) as any;
    expect(out.user).toBeUndefined();
  });

  it('4xx HttpException dusurulur, 5xx gecer', () => {
    expect(scrubEvent({} as any, { originalException: new BadRequestException('x') })).toBeNull();
    expect(scrubEvent({} as any, { originalException: new InternalServerErrorException() })).not.toBeNull();
  });
});

describe('captureServerError', () => {
  it('requestId tag ve yalnizca UUID userId eklenir', () => {
    const error = new Error('db down');
    captureServerError(error, { requestId: 'req-1', userId: USER_ID, job: 'purge' });
    expect(scope.setTag).toHaveBeenCalledWith('requestId', 'req-1');
    expect(scope.setTag).toHaveBeenCalledWith('job', 'purge');
    expect(scope.setUser).toHaveBeenCalledWith({ id: USER_ID });
    expect(Sentry.captureException).toHaveBeenCalledWith(error);
  });

  it('e-posta userId olarak kullanilmaz', () => {
    captureServerError(new Error('x'), { userId: 'a@b.com' });
    expect(scope.setUser).not.toHaveBeenCalled();
  });
});
