import { parseTrustProxy, validateEnv } from './env';

describe('parseTrustProxy', () => {
  it('varsayılan kapalı (false)', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
  });

  it('sayı hop sayısı olur', () => {
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('2')).toBe(2);
  });

  it('true ve isimli değerler korunur', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('loopback')).toBe('loopback');
    expect(parseTrustProxy('10.0.0.0/8, 127.0.0.1')).toBe('10.0.0.0/8, 127.0.0.1');
  });
});

describe('validateEnv', () => {
  const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

  it('geçerli geliştirme ortamında hata döndürmez', () => {
    expect(validateEnv({ ...base, NODE_ENV: 'development' })).toEqual([]);
  });

  it('DATABASE_URL eksikse anlaşılır hata verir', () => {
    const errors = validateEnv({ NODE_ENV: 'development' });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/DATABASE_URL/);
  });

  it('PORT sayı değilse hata verir', () => {
    expect(validateEnv({ ...base, PORT: 'abc' }).join()).toMatch(/PORT/);
  });

  it('DATABASE_SSL_REJECT_UNAUTHORIZED yalnızca true/false olabilir', () => {
    expect(validateEnv({ ...base, DATABASE_SSL_REJECT_UNAUTHORIZED: 'maybe' }).join()).toMatch(
      /DATABASE_SSL_REJECT_UNAUTHORIZED/,
    );
  });

  describe('production', () => {
    const prod = {
      ...base,
      NODE_ENV: 'production',
      SUPABASE_URL: 'https://x.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    };

    it('tam yapılandırma geçer', () => {
      expect(validateEnv(prod)).toEqual([]);
    });

    it('DEV_AUTH_BYPASS=true ise başlatmayı reddeder', () => {
      expect(validateEnv({ ...prod, DEV_AUTH_BYPASS: 'true' }).join()).toMatch(/DEV_AUTH_BYPASS/);
    });

    it('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY zorunludur', () => {
      const errors = validateEnv({ ...base, NODE_ENV: 'production' }).join();
      expect(errors).toMatch(/SUPABASE_URL/);
      expect(errors).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    });
  });
});

describe('validateEnv PURGE_JOB_ENABLED', () => {
  const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

  it('true/false ve boş kabul edilir, diğer değerler reddedilir', () => {
    expect(validateEnv({ ...base, PURGE_JOB_ENABLED: 'true' })).toEqual([]);
    expect(validateEnv({ ...base, PURGE_JOB_ENABLED: 'false' })).toEqual([]);
    expect(validateEnv(base)).toEqual([]);
    expect(validateEnv({ ...base, PURGE_JOB_ENABLED: 'yes' })).toEqual([
      'PURGE_JOB_ENABLED must be "true" or "false".',
    ]);
  });

  it('LOG_LEVEL yalnizca gecerli degerleri kabul eder', () => {
    expect(validateEnv({ ...base, LOG_LEVEL: 'debug' })).toEqual([]);
    expect(validateEnv({ ...base, LOG_LEVEL: 'WARN' })).toEqual([]);
    expect(validateEnv({ ...base, LOG_LEVEL: 'loud' }).join()).toMatch(/LOG_LEVEL/);
  });

  it('SENTRY_TRACES_SAMPLE_RATE 0..1 araliginda olmali', () => {
    for (const ok of ['0', '0.5', '1']) {
      expect(validateEnv({ ...base, SENTRY_TRACES_SAMPLE_RATE: ok })).toEqual([]);
    }
    for (const bad of ['1.5', '-0.1', 'abc']) {
      expect(validateEnv({ ...base, SENTRY_TRACES_SAMPLE_RATE: bad }).join()).toMatch(
        /SENTRY_TRACES_SAMPLE_RATE/,
      );
    }
  });

  it('SENTRY_DSN gecerli bir URL olmali', () => {
    expect(validateEnv({ ...base, SENTRY_DSN: 'http://public@127.0.0.1:9/1' })).toEqual([]);
    expect(validateEnv({ ...base, SENTRY_DSN: 'not a dsn' }).join()).toMatch(/SENTRY_DSN/);
  });
});
