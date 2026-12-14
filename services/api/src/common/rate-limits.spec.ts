import { Body, Controller, type INestApplication, Post, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerModule } from '@nestjs/throttler';
import type { AddressInfo } from 'node:net';
import { WaitlistController } from '../modules/waitlist/waitlist.controller';
import { WaitlistService } from '../modules/waitlist/waitlist.service';
import { HttpExceptionFilter } from './filters/http-exception.filter';
import { AppThrottlerGuard } from './guards/app-throttler.guard';
import { RATE_LIMITS, throttlerOptions } from './rate-limits';

describe('throttlerOptions', () => {
  it('env verilmezse global limit 60 saniyede 120 istektir', () => {
    expect(throttlerOptions({}).throttlers).toEqual([{ ttl: 60_000, limit: 120 }]);
  });

  it('env değerlerini kullanır, geçersiz değerlerde varsayılana döner', () => {
    expect(
      throttlerOptions({ RATE_LIMIT_WINDOW_SECONDS: '30', RATE_LIMIT_MAX_REQUESTS: '50' }).throttlers,
    ).toEqual([{ ttl: 30_000, limit: 50 }]);
    expect(
      throttlerOptions({ RATE_LIMIT_WINDOW_SECONDS: 'abc', RATE_LIMIT_MAX_REQUESTS: '-5' }).throttlers,
    ).toEqual([{ ttl: 60_000, limit: 120 }]);
  });

  it('RATE_LIMIT_SKIP_IPS listesindeki IP için sınırlamayı atlar (IPv4-mapped dahil)', () => {
    const { skipIf } = throttlerOptions({ RATE_LIMIT_SKIP_IPS: '10.0.0.5, ::1' });
    const contextFor = (ip: string) =>
      ({ switchToHttp: () => ({ getRequest: () => ({ ip }) }) }) as never;

    expect(skipIf?.(contextFor('10.0.0.5'))).toBe(true);
    expect(skipIf?.(contextFor('::ffff:10.0.0.5'))).toBe(true);
    expect(skipIf?.(contextFor('::1'))).toBe(true);
    expect(skipIf?.(contextFor('10.0.0.6'))).toBe(false);
  });

  it('RATE_LIMIT_SKIP_IPS boşsa hiçbir isteği atlamaz', () => {
    const { skipIf } = throttlerOptions({ RATE_LIMIT_SKIP_IPS: '' });

    expect(skipIf?.({ switchToHttp: () => ({ getRequest: () => ({ ip: '127.0.0.1' }) }) } as never)).toBe(
      false,
    );
  });

  describe('INTERNAL_API_KEY başlığı', () => {
    const key = 'k'.repeat(40);
    const contextFor = (headers: Record<string, string | string[] | undefined>, ip = '203.0.113.9') =>
      ({ switchToHttp: () => ({ getRequest: () => ({ ip, headers }) }) }) as never;

    it('doğru anahtarla gelen isteği atlar', () => {
      const { skipIf } = throttlerOptions({ INTERNAL_API_KEY: key });
      expect(skipIf?.(contextFor({ 'x-internal-api-key': key }))).toBe(true);
    });

    it('aynı uzunlukta yanlış anahtarı atlamaz', () => {
      const { skipIf } = throttlerOptions({ INTERNAL_API_KEY: key });
      expect(skipIf?.(contextFor({ 'x-internal-api-key': 'x'.repeat(40) }))).toBe(false);
    });

    it('farklı uzunluktaki anahtarı hata vermeden atlamaz', () => {
      const { skipIf } = throttlerOptions({ INTERNAL_API_KEY: key });
      expect(skipIf?.(contextFor({ 'x-internal-api-key': key.slice(0, 39) }))).toBe(false);
      expect(skipIf?.(contextFor({ 'x-internal-api-key': `${key}k` }))).toBe(false);
      expect(skipIf?.(contextFor({ 'x-internal-api-key': '' }))).toBe(false);
      expect(skipIf?.(contextFor({ 'x-internal-api-key': [key, key] }))).toBe(false);
    });

    it('başlık yoksa atlamaz', () => {
      const { skipIf } = throttlerOptions({ INTERNAL_API_KEY: key });
      expect(skipIf?.(contextFor({}))).toBe(false);
    });

    it('env boş, tanımsız veya 32 karakterden kısaysa başlık hiçbir zaman atlatmaz', () => {
      expect(throttlerOptions({}).skipIf?.(contextFor({ 'x-internal-api-key': '' }))).toBe(false);
      expect(throttlerOptions({}).skipIf?.(contextFor({ 'x-internal-api-key': 'undefined' }))).toBe(false);
      expect(
        throttlerOptions({ INTERNAL_API_KEY: '' }).skipIf?.(contextFor({ 'x-internal-api-key': '' })),
      ).toBe(false);
      const short = 's'.repeat(31);
      expect(
        throttlerOptions({ INTERNAL_API_KEY: short }).skipIf?.(contextFor({ 'x-internal-api-key': short })),
      ).toBe(false);
    });

    it('anahtar ayarlıyken IP listesi ile atlama çalışmaya devam eder', () => {
      const { skipIf } = throttlerOptions({ INTERNAL_API_KEY: key, RATE_LIMIT_SKIP_IPS: '10.0.0.5' });
      expect(skipIf?.(contextFor({}, '10.0.0.5'))).toBe(true);
      expect(skipIf?.(contextFor({ 'x-internal-api-key': 'wrong' }, '10.0.0.5'))).toBe(true);
      expect(skipIf?.(contextFor({}, '10.0.0.6'))).toBe(false);
    });
  });
});

@Controller('limited')
class LimitedController {
  @Post()
  @Throttle(RATE_LIMITS.reviewWrite)
  create(@Body() _body: unknown) {
    return { ok: true };
  }
}

describe('rate limiting over HTTP', () => {
  let app: INestApplication;
  let baseUrl: string;
  const join = jest.fn().mockResolvedValue({ email: 'a@b.co', city: null, locale: null, createdAt: '' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(throttlerOptions({}))],
      controllers: [WaitlistController, LimitedController],
      providers: [
        { provide: WaitlistService, useValue: { join } },
        { provide: APP_GUARD, useClass: AppThrottlerGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (path: string, body: unknown) =>
    fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('POST /waitlist: aynı IP için dakikada 5 istekten sonra ApiError biçiminde 429 döner', async () => {
    const body = { email: 'parent@example.com', consent: true };
    const statuses: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await post('/waitlist', body)).status);
    }
    const blocked = await post('/waitlist', body);

    expect(statuses).toEqual([201, 201, 201, 201, 201]);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    await expect(blocked.json()).resolves.toMatchObject({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Too many requests, please try again later.',
    });
    expect(join).toHaveBeenCalledTimes(5);
  });

  it('review/report yazma limiti dakikada 10 istektir', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push((await post('/limited', {})).status);
    }

    expect(statuses.slice(0, 10).every((status) => status === 201)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
