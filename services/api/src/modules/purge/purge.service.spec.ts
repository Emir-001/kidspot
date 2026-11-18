import type { DatabaseService } from '../../database/database.service';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import { PurgeService, purgeJobEnabled } from './purge.service';

const REQ = { id: 'r1', user_id: 'u1' };

function setup(opts: {
  due?: Array<{ id: string; user_id: string }>;
  deletedAt?: Date | null | 'missing';
  storageOk?: boolean;
  authOk?: boolean;
  lock?: boolean;
}) {
  const { due = [REQ], deletedAt = new Date(), storageOk = true, authOk = true, lock = true } = opts;
  const query = jest.fn(async (sql: string, _params?: unknown[]) => {
    if (sql.includes('FROM deletion_requests')) return { rows: due };
    if (sql.startsWith('SELECT deleted_at')) {
      return { rows: deletedAt === 'missing' ? [] : [{ deleted_at: deletedAt }] };
    }
    return { rows: [] };
  });
  const txQuery = jest.fn(async (_sql: string, _params?: unknown[]) => ({ rows: [] }));
  const db = {
    query,
    transaction: jest.fn(async (fn: (c: { query: typeof txQuery }) => Promise<unknown>) =>
      fn({ query: txQuery }),
    ),
    withAdvisoryLock: jest.fn(async (_key: number, fn: () => Promise<unknown>) =>
      lock ? { result: await fn() } : null,
    ),
  } as unknown as DatabaseService;
  const admin = {
    deleteUserFolder: jest.fn().mockResolvedValue(storageOk),
    deleteAuthUser: jest.fn().mockResolvedValue(authOk),
  };
  const service = new PurgeService(db, admin as unknown as SupabaseAdminService);
  return { service, query, txQuery, admin, db };
}

describe('PurgeService.run', () => {
  it('vadesi gelen isteği işler: storage + auth + users hard delete + processed_at', async () => {
    const { service, admin, txQuery } = setup({});

    await expect(service.run()).resolves.toEqual({ locked: true, due: 1, purged: 1, failed: 0 });

    expect(admin.deleteUserFolder).toHaveBeenCalledWith('review-photos', 'u1');
    expect(admin.deleteAuthUser).toHaveBeenCalledWith('u1');
    expect(String(txQuery.mock.calls[0][0])).toContain('DELETE FROM users');
    expect(txQuery.mock.calls[0][1]).toEqual(['u1']);
    expect(String(txQuery.mock.calls[1][0])).toContain('processed_at = now()');
  });

  it('vade sorgusu yalnızca işlenmemiş ve scheduled_for <= now() olanları seçer', async () => {
    const { service, query } = setup({ due: [] });
    await service.run();
    const sql = String(query.mock.calls[0][0]);
    expect(sql).toContain('processed_at IS NULL');
    expect(sql).toContain('scheduled_for <= now()');
  });

  it.each([
    ['storage', { storageOk: false }],
    ['auth', { authOk: false }],
  ])('%s silme başarısızsa users satırı silinmez, istek işlenmemiş kalır (tekrar denenir)', async (_n, opts) => {
    const { service, query, txQuery } = setup(opts);

    await expect(service.run()).resolves.toMatchObject({ purged: 0, failed: 1 });

    expect(txQuery).not.toHaveBeenCalled();
    const failure = query.mock.calls.find(([sql]) => String(sql).includes('attempts = attempts + 1'));
    expect(String(failure?.[0])).not.toContain('processed_at');
    expect(String(failure?.[1]?.[1])).toMatch(/deletion failed/);
  });

  it('bir isteğin hatası diğerlerini engellemez', async () => {
    const { service, admin } = setup({ due: [REQ, { id: 'r2', user_id: 'u2' }] });
    admin.deleteUserFolder.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await expect(service.run()).resolves.toMatchObject({ due: 2, purged: 1, failed: 1 });
  });

  it('soft-delete edilmemiş kullanıcıya dokunmaz', async () => {
    const { service, admin, txQuery } = setup({ deletedAt: null });

    await expect(service.run()).resolves.toMatchObject({ purged: 0, failed: 1 });

    expect(admin.deleteUserFolder).not.toHaveBeenCalled();
    expect(admin.deleteAuthUser).not.toHaveBeenCalled();
    expect(txQuery).not.toHaveBeenCalled();
  });

  it('users satırı zaten yoksa (önceki yarım çalışma) isteği yine tamamlar', async () => {
    const { service } = setup({ deletedAt: 'missing' });
    await expect(service.run()).resolves.toMatchObject({ purged: 1, failed: 0 });
  });

  it('başka instance kilidi tutuyorsa hiçbir şey yapmaz', async () => {
    const { service, query } = setup({ lock: false });
    await expect(service.run()).resolves.toEqual({ locked: false, due: 0, purged: 0, failed: 0 });
    expect(query).not.toHaveBeenCalled();
  });
});

describe('purgeJobEnabled', () => {
  it('varsayılan: production açık, diğerleri kapalı', () => {
    expect(purgeJobEnabled({ NODE_ENV: 'production' })).toBe(true);
    expect(purgeJobEnabled({ NODE_ENV: 'development' })).toBe(false);
    expect(purgeJobEnabled({})).toBe(false);
  });

  it('PURGE_JOB_ENABLED açıkça belirtilirse ona uyulur', () => {
    expect(purgeJobEnabled({ NODE_ENV: 'production', PURGE_JOB_ENABLED: 'false' })).toBe(false);
    expect(purgeJobEnabled({ NODE_ENV: 'development', PURGE_JOB_ENABLED: 'true' })).toBe(true);
  });
});
