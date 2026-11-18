import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import pino from 'pino';
import pinoHttp from 'pino-http';
import {
  buildLoggerParams,
  isHealthPath,
  pathOf,
  REDACT_PATHS,
  resolveLogLevel,
  userIdOf,
} from './logging';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function collector() {
  const lines: Record<string, any>[] = [];
  const stream = new Writable({
    write(chunk, _enc, done) {
      lines.push(JSON.parse(chunk.toString()));
      done();
    },
  });
  return { lines, stream };
}

describe('redaction', () => {
  it('hassas baslik ve alanlar maskelenir', () => {
    const { lines, stream } = collector();
    const log = pino({ redact: { paths: REDACT_PATHS, censor: '[REDACTED]' } }, stream);
    log.info({
      req: {
        headers: {
          authorization: 'Bearer secret-token',
          cookie: 'sid=abc',
          'x-dev-user-id': USER_ID,
          accept: 'json',
        },
        body: { email: 'a@b.com' },
        query: { lat: '41.0', lng: '29.0', email: 'a@b.com', q: 'park' },
      },
      body: { email: 'a@b.com', password: 'hunter2', token: 'abc', name: 'Ayse' },
      user: { email: 'a@b.com', accessToken: 'x' },
    });
    const out = JSON.stringify(lines[0]);
    for (const secret of ['secret-token', 'sid=abc', USER_ID, 'a@b.com', 'hunter2', '41.0', '29.0', '"abc"']) {
      expect(out).not.toContain(secret);
    }
    expect(lines[0].req.headers.accept).toBe('json');
    expect(lines[0].req.query.q).toBe('park');
    expect(lines[0].body.name).toBe('Ayse');
  });
});

describe('helpers', () => {
  it('pathOf sorguyu atar', () => {
    expect(pathOf('/api/v1/search?lat=41&lng=29&email=a@b.com')).toBe('/api/v1/search');
    expect(pathOf('/a#frag')).toBe('/a');
    expect(pathOf(undefined)).toBe('');
  });

  it('isHealthPath liveness ve readiness yollarini tanir', () => {
    expect(isHealthPath('/api/v1/health')).toBe(true);
    expect(isHealthPath('/api/v1/health/ready?x=1')).toBe(true);
    expect(isHealthPath('/api/v1/healthy')).toBe(false);
    expect(isHealthPath('/api/v1/venues')).toBe(false);
  });

  it('userIdOf yalnizca UUID dondurur', () => {
    expect(userIdOf({ user: { id: USER_ID } } as never)).toBe(USER_ID);
    expect(userIdOf({ user: { id: 'a@b.com' } } as never)).toBeUndefined();
    expect(userIdOf({} as never)).toBeUndefined();
  });

  it('LOG_LEVEL gecersizse info', () => {
    expect(resolveLogLevel({ LOG_LEVEL: 'DEBUG' })).toBe('debug');
    expect(resolveLogLevel({ LOG_LEVEL: 'loud' })).toBe('info');
    expect(resolveLogLevel({})).toBe('info');
  });

  it('pino-pretty yalnizca development ortaminda kullanilir', () => {
    const transport = (env: Record<string, string>) =>
      (buildLoggerParams(env).pinoHttp as { transport?: unknown }).transport;
    expect(transport({ NODE_ENV: 'development' })).toBeDefined();
    expect(transport({ NODE_ENV: 'production' })).toBeUndefined();
    expect(transport({})).toBeUndefined();
  });
});

describe('istek logu (pino-http, gercek HTTP sunucusu)', () => {
  let server: Server;
  let base: string;
  let lines: Record<string, any>[];

  beforeEach(async () => {
    const sink = collector();
    lines = sink.lines;
    const opts = buildLoggerParams({ NODE_ENV: 'production' }).pinoHttp as any;
    const logger = pinoHttp({ ...opts, stream: sink.stream });
    server = createServer((req, res) => {
      logger(req, res);
      if (req.url?.startsWith('/auth')) (req as any).user = { id: USER_ID, email: 'a@b.com' };
      res.statusCode = req.url?.startsWith('/missing') ? 404 : 200;
      res.end('ok');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  it('method, path, status, sure, requestId, userId yazar; header ve query yazmaz', async () => {
    const res = await fetch(`${base}/auth?lat=41.01&lng=28.97&email=a@b.com`, {
      headers: {
        authorization: 'Bearer top-secret',
        cookie: 'sid=1',
        'x-dev-user-id': USER_ID,
        'x-request-id': 'req-42',
      },
    });
    await settle();
    expect(res.headers.get('x-request-id')).toBe('req-42');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 30,
      requestId: 'req-42',
      userId: USER_ID,
      req: { method: 'GET', path: '/auth' },
      res: { statusCode: 200 },
    });
    expect(typeof lines[0].responseTime).toBe('number');
    const out = JSON.stringify(lines[0]);
    for (const leaked of ['top-secret', 'sid=1', '41.01', '28.97', 'a@b.com']) {
      expect(out).not.toContain(leaked);
    }
  });

  it('gecersiz x-request-id yeni UUID ile degistirilir ve yanita yansimaz', async () => {
    const res = await fetch(`${base}/x`, { headers: { 'x-request-id': 'bad id with spaces' } });
    await settle();
    const id = res.headers.get('x-request-id') as string;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(lines[0].requestId).toBe(id);
  });

  it('4xx warn seviyesinde loglanir', async () => {
    await fetch(`${base}/missing`);
    await settle();
    expect(lines[0]).toMatchObject({ level: 40, res: { statusCode: 404 } });
  });

  it('health istekleri loglanmaz', async () => {
    await fetch(`${base}/api/v1/health`);
    await fetch(`${base}/api/v1/health/ready`);
    await settle();
    expect(lines).toHaveLength(0);
  });
});
