import { type FindOperator, IsNull, Not } from 'typeorm';
import { createOrm, type OrmCall } from '../../../test/orm-mock';
import type { DatabaseService } from '../../database/database.service';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import { PurgeService, purgeJobEnabled } from './purge.service';

const REQ = { id: 'r1', userId: 'u1' };

function setup(opts: {
  due?: Array<{ id: string; userId: string }>;
  deletedAt?: Date | null | 'missing';
  storageOk?: boolean;
  authOk?: boolean;
  lock?: boolean;
}) {
  const { due = [REQ], deletedAt = new Date(), storageOk = true, authOk = true, lock = true } = opts;
  const orm = createOrm((q: OrmCall) => {
    if (q.op === 'getMany' && q.entity === 'DeletionRequest') return due;
    if (q.op === 'findOne' && q.entity === 'User') {
      return deletedAt === 'missing' ? null : { id: 'u1', deletedAt };
    }
  });
  const db = {
    withAdvisoryLock: jest.fn(async (_key: number, fn: () => Promise<unknown>) =>
      lock ? { result: await fn() } : null,
    ),
  } as unknown as DatabaseService;
  const admin = {
    deleteUserFolder: jest.fn().mockResolvedValue(storageOk),
    deleteAuthUser: jest.fn().mockResolvedValue(authOk),
  };
  const service = new PurgeService(db, orm.dataSource, admin as unknown as SupabaseAdminService);
  const txCalls = () => orm.calls.filter((c) => c.inTransaction);
  return { service, orm, txCalls, admin, db };
}

/** `set({ x: () => 'sql' })` values rendered as the SQL TypeORM would emit. */
function sqlValues(values: unknown): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values as Record<string, unknown>).map(([k, v]) => [k, typeof v === 'function' ? v() : v]),
  );
}

describe('PurgeService.run', () => {
  it('vadesi gelen isteği işler: storage + auth + users hard delete + processed_at', async () => {
    const { service, admin, txCalls } = setup({});

    await expect(service.run()).resolves.toEqual({ locked: true, due: 1, purged: 1, failed: 0 });

    expect(admin.deleteUserFolder).toHaveBeenCalledWith('review-photos', 'u1');
    expect(admin.deleteAuthUser).toHaveBeenCalledWith('u1');
    const [del, processed] = txCalls();
    expect(del).toMatchObject({ op: 'delete', entity: 'User' });
    const criteria = del.args[0] as { id: string; deletedAt: FindOperator<unknown> };
    expect(criteria.id).toBe('u1');
    // deleted_at IS NOT NULL
    expect(criteria.deletedAt).toEqual(Not(IsNull()));
    expect(processed).toMatchObject({ op: 'update', entity: 'DeletionRequest', args: [{ id: 'r1' }, expect.anything()] });
    expect(sqlValues(processed.args[1])).toEqual({
      processedAt: 'now()',
      attempts: 'attempts + 1',
      lastAttemptAt: 'now()',
      lastError: null,
    });
  });

  it('vade sorgusu yalnızca işlenmemiş ve scheduled_for <= now() olanları seçer', async () => {
    const { service, orm } = setup({ due: [] });
    await service.run();
    const q = orm.find('getMany', 'DeletionRequest');
    expect(q?.text).toContain('d.processedAt IS NULL');
    expect(q?.text).toContain('d.scheduledFor <= now()');
    expect(q?.chain).toContainEqual({ method: 'limit', args: [100] });
  });

  it.each([
    ['storage', { storageOk: false }],
    ['auth', { authOk: false }],
  ])('%s silme başarısızsa users satırı silinmez, istek işlenmemiş kalır (tekrar denenir)', async (_n, opts) => {
    const { service, orm, txCalls } = setup(opts);

    await expect(service.run()).resolves.toMatchObject({ purged: 0, failed: 1 });

    expect(txCalls()).toHaveLength(0);
    const failure = orm.find('update', 'DeletionRequest');
    const values = sqlValues(failure?.args[1]);
    expect(values.attempts).toBe('attempts + 1');
    expect(values).not.toHaveProperty('processedAt');
    expect(String(values.lastError)).toMatch(/deletion failed/);
  });

  it('bir isteğin hatası diğerlerini engellemez', async () => {
    const { service, admin } = setup({ due: [REQ, { id: 'r2', userId: 'u2' }] });
    admin.deleteUserFolder.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await expect(service.run()).resolves.toMatchObject({ due: 2, purged: 1, failed: 1 });
  });

  it('soft-delete edilmemiş kullanıcıya dokunmaz', async () => {
    const { service, admin, txCalls } = setup({ deletedAt: null });

    await expect(service.run()).resolves.toMatchObject({ purged: 0, failed: 1 });

    expect(admin.deleteUserFolder).not.toHaveBeenCalled();
    expect(admin.deleteAuthUser).not.toHaveBeenCalled();
    expect(txCalls()).toHaveLength(0);
  });

  it('users satırı zaten yoksa (önceki yarım çalışma) isteği yine tamamlar', async () => {
    const { service } = setup({ deletedAt: 'missing' });
    await expect(service.run()).resolves.toMatchObject({ purged: 1, failed: 0 });
  });

  it('başka instance kilidi tutuyorsa hiçbir şey yapmaz', async () => {
    const { service, orm } = setup({ lock: false });
    await expect(service.run()).resolves.toEqual({ locked: false, due: 0, purged: 0, failed: 0 });
    expect(orm.calls).toHaveLength(0);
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
