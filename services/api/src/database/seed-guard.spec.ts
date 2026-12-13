import { assertSeedAllowed, demoAuthTarget, demoUsersEnabled } from './seed-guard';

const local = 'postgres://kidspot:pw@localhost:5432/kidspot';

describe('assertSeedAllowed', () => {
  it('yerel veritabanında bayraksız çalışır ve uzak değildir', () => {
    expect(assertSeedAllowed({ DATABASE_URL: local }, [])).toEqual({ remote: false });
    expect(
      assertSeedAllowed({ DATABASE_URL: 'postgres://u:p@127.0.0.1:5432/db' }, []).remote,
    ).toBe(false);
    expect(
      assertSeedAllowed({ DATABASE_URL: 'postgres://u:p@host.docker.internal/db' }, []).remote,
    ).toBe(false);
  });

  it('NODE_ENV=production bayraksız reddedilir', () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: local, NODE_ENV: 'production' }, [])).toThrow(
      /--allow-remote/,
    );
  });

  it('localhost dışı host bayraksız reddedilir', () => {
    expect(() =>
      assertSeedAllowed({ DATABASE_URL: 'postgres://u:p@db.example.supabase.co:5432/postgres' }, []),
    ).toThrow(/--allow-remote/);
  });

  it('--allow-remote ile uzak host kabul edilir', () => {
    expect(
      assertSeedAllowed({ DATABASE_URL: 'postgres://u:p@db.example.com/db' }, ['--allow-remote']),
    ).toEqual({ remote: true });
  });

  it('geçersiz DATABASE_URL reddedilir', () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: 'not a url' }, [])).toThrow(/DATABASE_URL/);
  });
});

describe('demoUsersEnabled', () => {
  it('yerelde varsayılan açık', () => {
    expect(demoUsersEnabled({}, false)).toBe(true);
  });

  it('uzakta varsayılan kapalı', () => {
    expect(demoUsersEnabled({}, true)).toBe(false);
  });

  it('SEED_DEMO_USERS açıkça belirtilirse ona uyulur', () => {
    expect(demoUsersEnabled({ SEED_DEMO_USERS: 'true' }, true)).toBe(true);
    expect(demoUsersEnabled({ SEED_DEMO_USERS: 'false' }, false)).toBe(false);
  });
});

describe('demoAuthTarget', () => {
  const KEY = 'service-role-test-key';
  const base = { SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_SERVICE_ROLE_KEY: KEY };

  it('SUPABASE_URL yoksa atlanır (ok: false)', () => {
    const result = demoAuthTarget({ SUPABASE_SERVICE_ROLE_KEY: KEY }, []);
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(/not set/) });
  });

  it('SUPABASE_SERVICE_ROLE_KEY yoksa atlanır (ok: false)', () => {
    const result = demoAuthTarget({ SUPABASE_URL: 'http://127.0.0.1:54321' }, []);
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(/not set/) });
  });

  it('geçersiz SUPABASE_URL reddedilir (ok: false)', () => {
    const result = demoAuthTarget({ ...base, SUPABASE_URL: 'not a url' }, []);
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(/not a valid URL/) });
  });

  it('yerel olmayan host bayraksız atlanır ve sebep host adını içerir', () => {
    const result = demoAuthTarget({ ...base, SUPABASE_URL: 'https://abcdefgh.supabase.co' }, []);
    expect(result).toEqual({ ok: false, reason: expect.stringContaining('abcdefgh.supabase.co') });
  });

  it('yerel olmayan host --allow-remote ile kabul edilir', () => {
    const result = demoAuthTarget({ ...base, SUPABASE_URL: 'https://abcdefgh.supabase.co' }, ['--allow-remote']);
    expect(result).toEqual({ ok: true, url: 'https://abcdefgh.supabase.co', serviceRoleKey: KEY });
  });

  it.each([
    ['localhost', 'http://localhost:54321'],
    ['127.0.0.1', 'http://127.0.0.1:54321'],
    ['[::1]', 'http://[::1]:54321'],
    ['host.docker.internal', 'http://host.docker.internal:54321'],
  ])('yerel host (%s) bayraksız kabul edilir', (_label, url) => {
    expect(demoAuthTarget({ ...base, SUPABASE_URL: url }, [])).toEqual({
      ok: true,
      url,
      serviceRoleKey: KEY,
    });
  });

  it('sondaki eğik çizgi URL\'den kırpılır', () => {
    expect(demoAuthTarget({ ...base, SUPABASE_URL: 'http://127.0.0.1:54321/' }, [])).toEqual({
      ok: true,
      url: 'http://127.0.0.1:54321',
      serviceRoleKey: KEY,
    });
  });

  it('büyük harfli yerel host (LOCALHOST) küçük harfe çevrilip yerel sayılır', () => {
    expect(demoAuthTarget({ ...base, SUPABASE_URL: 'http://LOCALHOST:54321' }, []).ok).toBe(true);
  });
});
