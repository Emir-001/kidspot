import type { DataSource } from 'typeorm';
import { createOrm, type OrmCall } from '../../test/orm-mock';
import { DatabaseService } from './database.service';

const KEY = 726001001;

/**
 * `locked`: result of `pg_try_advisory_lock`. `lockError`: makes the lock query throw.
 * The ORM mock records every query and every QueryRunner release (`op: 'release'`), so
 * `orm.calls` shows the exact order: lock → work → unlock → release.
 */
function setup(opts: { locked?: boolean; lockError?: Error } = {}) {
  const { locked = true, lockError } = opts;
  const orm = createOrm((q: OrmCall) => {
    if (q.op === 'release') return undefined;
    if (q.op !== 'query') return undefined;
    if (q.text.includes('pg_try_advisory_lock')) {
      if (lockError) throw lockError;
      return [{ locked }];
    }
    return [];
  });
  const service = new DatabaseService(orm.dataSource as DataSource);
  /** Ordered labels of the lock-related steps seen by the mock. */
  const steps = (): string[] =>
    orm.calls
      .filter((c) => c.op === 'release' || (c.op === 'query' && /pg_(try_)?advisory_(lock|unlock)/.test(c.text)))
      .map((c) => {
        if (c.op === 'release') return 'release';
        return c.text.includes('pg_try_advisory_lock') ? 'lock' : 'unlock';
      });
  const unlockCalls = () => orm.calls.filter((c) => c.op === 'query' && c.text.includes('pg_advisory_unlock'));
  return { service, orm, steps, unlockCalls };
}

describe('DatabaseService.withAdvisoryLock', () => {
  it('kilit alınamazsa null döner, fn çalıştırılmaz ve QueryRunner serbest bırakılır', async () => {
    const { service, orm, steps, unlockCalls } = setup({ locked: false });
    const fn = jest.fn(async () => 'should not run');

    await expect(service.withAdvisoryLock(KEY, fn)).resolves.toBeNull();

    expect(fn).not.toHaveBeenCalled();
    expect(unlockCalls()).toHaveLength(0);
    expect(orm.calls.find((c) => c.text.includes('pg_try_advisory_lock'))?.args[1]).toEqual([KEY]);
    expect(steps()).toEqual(['lock', 'release']);
  });

  it('kilit alınırsa fn çalışır, sonucunu { result } olarak döner ve kilidi açtıktan sonra QueryRunner serbest bırakır', async () => {
    const { service, steps, unlockCalls } = setup({ locked: true });
    const fn = jest.fn(async () => ({ purged: 3 }));

    await expect(service.withAdvisoryLock(KEY, fn)).resolves.toEqual({ result: { purged: 3 } });

    expect(fn).toHaveBeenCalledTimes(1);
    expect(unlockCalls()[0]?.args[1]).toEqual([KEY]);
    // The session lock belongs to this connection: unlock must happen before it goes back to the pool.
    expect(steps()).toEqual(['lock', 'unlock', 'release']);
  });

  it('fn hata fırlatırsa kilit açılır, QueryRunner serbest bırakılır ve hata yukarı iletilir', async () => {
    const { service, steps, unlockCalls } = setup({ locked: true });

    await expect(
      service.withAdvisoryLock(KEY, async () => {
        throw new Error('purge failed');
      }),
    ).rejects.toThrow('purge failed');

    expect(unlockCalls()[0]?.args[1]).toEqual([KEY]);
    expect(steps()).toEqual(['lock', 'unlock', 'release']);
  });

  it('kilit sorgusu hata verirse fn çalışmaz, kilit açılmaya çalışılmaz ve QueryRunner serbest bırakılır', async () => {
    const { service, steps, unlockCalls } = setup({ lockError: new Error('connection lost') });
    const fn = jest.fn(async () => 'should not run');

    await expect(service.withAdvisoryLock(KEY, fn)).rejects.toThrow('connection lost');

    expect(fn).not.toHaveBeenCalled();
    expect(unlockCalls()).toHaveLength(0);
    expect(steps()).toEqual(['lock', 'release']);
  });
});
