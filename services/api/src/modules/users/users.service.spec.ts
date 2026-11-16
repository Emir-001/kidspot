import type { DatabaseService } from '../../database/database.service';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import { UsersService } from './users.service';

const user = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };
const SCHEDULED = new Date('2026-12-17T00:00:00Z');

function setup(queued: Array<{ scheduled_for: Date }>, photosOk = true, authOk = true) {
  const clientQuery = jest.fn(async (sql: string, _params?: unknown[]) =>
    sql.includes('deletion_requests') ? { rowCount: queued.length, rows: queued } : { rowCount: 2, rows: [] },
  );
  const db = {
    query: jest.fn(),
    transaction: jest.fn(async (fn: (c: { query: jest.Mock }) => unknown) => fn({ query: clientQuery })),
  };
  const admin = {
    deleteUserFolder: jest.fn().mockResolvedValue(photosOk),
    deleteAuthUser: jest.fn().mockResolvedValue(authOk),
  };
  const service = new UsersService(db as unknown as DatabaseService, admin as unknown as SupabaseAdminService);
  return { service, db, admin, clientQuery };
}

describe('UsersService.requestDeletion', () => {
  it('soft-delete + kuyruk ile aynı transaction içinde yorumları removed yapar', async () => {
    const { service, db, clientQuery } = setup([{ scheduled_for: SCHEDULED }]);

    await service.requestDeletion(user);

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(db.query).not.toHaveBeenCalled();
    const reviewUpdate = clientQuery.mock.calls.find(([sql]) => String(sql).startsWith('UPDATE reviews'));
    expect(reviewUpdate?.[0]).toContain("status = 'removed'");
    expect(reviewUpdate?.[1]).toEqual([user.id]);
  });

  it('kullanıcının review-photos klasörünü ve auth kullanıcısını siler, sonuçları döndürür', async () => {
    const { service, admin } = setup([{ scheduled_for: SCHEDULED }]);

    await expect(service.requestDeletion(user)).resolves.toEqual({
      scheduledFor: SCHEDULED,
      authUserDeleted: true,
      photosDeleted: true,
    });
    expect(admin.deleteUserFolder).toHaveBeenCalledWith('review-photos', user.id);
    expect(admin.deleteAuthUser).toHaveBeenCalledWith(user.id);
  });

  it('foto silme başarısızsa photosDeleted=false döner ama kuyruk kaydı ve auth silme yine yapılır', async () => {
    const { service, admin } = setup([{ scheduled_for: SCHEDULED }], false);

    await expect(service.requestDeletion(user)).resolves.toMatchObject({
      scheduledFor: SCHEDULED,
      photosDeleted: false,
      authUserDeleted: true,
    });
    expect(admin.deleteAuthUser).toHaveBeenCalled();
  });

  it('profil yoksa scheduledFor null, depolama ve auth yine temizlenir', async () => {
    const { service, admin } = setup([]);

    await expect(service.requestDeletion(user)).resolves.toMatchObject({ scheduledFor: null });
    expect(admin.deleteUserFolder).toHaveBeenCalled();
    expect(admin.deleteAuthUser).toHaveBeenCalled();
  });
});
