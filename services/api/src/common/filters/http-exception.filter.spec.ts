jest.mock('../../observability/sentry', () => ({ captureServerError: jest.fn() }));

import { BadRequestException, HttpException, ServiceUnavailableException } from '@nestjs/common';
import { captureServerError } from '../../observability/sentry';
import { HttpExceptionFilter } from './http-exception.filter';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function run(exception: unknown, request: Record<string, unknown>) {
  const json = jest.fn();
  const response = { status: jest.fn().mockReturnValue({ json }) };
  const host = {
    switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }),
  };
  new HttpExceptionFilter().catch(exception, host as never);
  return { status: response.status.mock.calls[0][0], body: json.mock.calls[0][0] };
}

beforeEach(() => jest.clearAllMocks());

describe('HttpExceptionFilter', () => {
  it('4xx Sentry e gonderilmez', () => {
    const { status } = run(new BadRequestException('bad'), { method: 'GET', url: '/x', headers: {} });
    expect(status).toBe(400);
    expect(captureServerError).not.toHaveBeenCalled();
  });

  it('beklenmeyen hata 500 olur ve requestId + userId ile gonderilir', () => {
    const error = new Error('boom');
    const { status, body } = run(error, {
      id: 'req-7',
      method: 'GET',
      url: '/api/v1/x?lat=41',
      headers: {},
      user: { id: USER_ID },
    });
    expect(status).toBe(500);
    expect(body.requestId).toBe('req-7');
    expect(captureServerError).toHaveBeenCalledWith(error, { requestId: 'req-7', userId: USER_ID });
  });

  it('5xx HttpException da gonderilir', () => {
    run(new ServiceUnavailableException(), { method: 'GET', url: '/x', headers: {} });
    expect(captureServerError).toHaveBeenCalledTimes(1);
    run(new HttpException('x', 502), { method: 'GET', url: '/x', headers: {} });
    expect(captureServerError).toHaveBeenCalledTimes(2);
  });

  it('e-posta userId Sentry e tasinmaz', () => {
    run(new Error('x'), { method: 'GET', url: '/x', headers: {}, user: { id: 'a@b.com' } });
    expect((captureServerError as jest.Mock).mock.calls[0][1].userId).toBeUndefined();
  });

  it('guvenli x-request-id yansir, guvensiz olan yeni UUID ile degisir', () => {
    const ok = run(new BadRequestException(), {
      method: 'GET',
      url: '/x',
      headers: { 'x-request-id': 'abc-1' },
    });
    expect(ok.body.requestId).toBe('abc-1');
    const bad = run(new BadRequestException(), {
      method: 'GET',
      url: '/x',
      headers: { 'x-request-id': '<script>alert(1)</script>' },
    });
    expect(bad.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
