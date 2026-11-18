import { grantAdmin, parseGrantArgs } from './grant-admin';
import { assertScriptAllowed } from './seed-guard';

function dbWith(user: Record<string, unknown> | null) {
  const query = jest.fn(async (sql: string) => ({ rows: sql.startsWith('SELECT') && user ? [user] : [] }));
  return { query } as unknown as Parameters<typeof grantAdmin>[0] & { query: jest.Mock };
}

describe('grantAdmin', () => {
  it('onboarded kullanıcıyı admin yapar ve audit satırı yazar', async () => {
    const db = dbWith({ id: 'u1', email: 'a@b.c', role: 'parent', age_verified: true });
    await expect(grantAdmin(db, 'a@b.c')).resolves.toEqual({ status: 'granted', userId: 'u1', email: 'a@b.c' });
    const sqls = (db.query as jest.Mock).mock.calls.map(([sql]) => String(sql));
    expect(sqls.some((s) => s.startsWith('UPDATE users SET role'))).toBe(true);
    expect(sqls.some((s) => s.includes('INSERT INTO moderation_actions'))).toBe(true);
  });

  it('zaten admin ise hiçbir şey yazmaz', async () => {
    const db = dbWith({ id: 'u1', email: 'a@b.c', role: 'admin', age_verified: true });
    await expect(grantAdmin(db, 'a@b.c')).resolves.toMatchObject({ status: 'already_admin' });
    expect((db.query as jest.Mock).mock.calls).toHaveLength(1);
  });

  it('onboarding tamamlamamış kullanıcıyı reddeder', async () => {
    const db = dbWith({ id: 'u1', email: 'a@b.c', role: 'parent', age_verified: false });
    await expect(grantAdmin(db, 'a@b.c')).resolves.toEqual({ status: 'not_onboarded', userId: 'u1' });
    expect((db.query as jest.Mock).mock.calls).toHaveLength(1);
  });

  it('kullanıcı yoksa not_found döner', async () => {
    await expect(grantAdmin(dbWith(null), 'x@y.z')).resolves.toEqual({ status: 'not_found' });
  });
});

describe('parseGrantArgs', () => {
  it('e-postayı bayraklardan ayırır; geçersiz/eksik e-posta null', () => {
    expect(parseGrantArgs(['--allow-remote', 'a@b.c'])).toEqual({ email: 'a@b.c' });
    expect(parseGrantArgs([])).toEqual({ email: null });
    expect(parseGrantArgs(['not-an-email'])).toEqual({ email: null });
  });
});

describe('assertScriptAllowed', () => {
  const local = 'postgres://u:p@localhost:5432/db';
  it('yerelde çalışır, uzak/production DB bayraksız reddedilir', () => {
    expect(assertScriptAllowed({ DATABASE_URL: local }, [], 'grant admin')).toEqual({ remote: false });
    expect(() =>
      assertScriptAllowed({ DATABASE_URL: 'postgres://u:p@db.example.com/db' }, [], 'grant admin'),
    ).toThrow(/Refusing to grant admin.*--allow-remote/);
    expect(() =>
      assertScriptAllowed({ DATABASE_URL: local, NODE_ENV: 'production' }, [], 'grant admin'),
    ).toThrow(/--allow-remote/);
    expect(
      assertScriptAllowed({ DATABASE_URL: 'postgres://u:p@db.example.com/db' }, ['--allow-remote'], 'grant admin'),
    ).toEqual({ remote: true });
  });
});
