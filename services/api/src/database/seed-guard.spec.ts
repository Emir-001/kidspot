import { assertSeedAllowed, demoUsersEnabled } from './seed-guard';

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
