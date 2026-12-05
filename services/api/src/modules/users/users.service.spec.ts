import { createOrm, type OrmCall } from '../../../test/orm-mock';
import { User } from '../../database/entities';
import type { SupabaseAdminService } from '../auth/supabase-admin.service';
import { UsersService } from './users.service';

const user = { id: '11111111-2222-4333-8444-555555555555', email: 'p@example.com' };
const SCHEDULED = new Date('2026-12-17T00:00:00Z');

function setup(queued: Array<{ scheduled_for: Date }>, photosOk = true, authOk = true) {
  const orm = createOrm((q: OrmCall) => {
    // Soft delete of the profile: one row when a profile exists.
    if (q.entity === 'User' && q.kind === 'update') return { affected: queued.length, raw: [] };
    if (q.entity === 'DeletionRequest' && q.kind === 'insert') return { raw: queued, identifiers: [] };
    if (q.entity === 'Review' && q.op === 'update') return { affected: 2, raw: [] };
  });
  const admin = {
    deleteUserFolder: jest.fn().mockResolvedValue(photosOk),
    deleteAuthUser: jest.fn().mockResolvedValue(authOk),
  };
  const service = new UsersService(orm.repo(User), orm.dataSource, admin as unknown as SupabaseAdminService);
  return { service, orm, admin };
}

describe('UsersService.requestDeletion', () => {
  it('soft-delete + kuyruk ile aynı transaction içinde yorumları removed yapar', async () => {
    const { service, orm } = setup([{ scheduled_for: SCHEDULED }]);

    await service.requestDeletion(user);

    expect((orm.dataSource as { transaction: jest.Mock }).transaction).toHaveBeenCalledTimes(1);
    expect(orm.calls.every((c) => c.inTransaction)).toBe(true);
    const soft = orm.calls.find((c) => c.entity === 'User' && c.kind === 'update');
    expect(soft?.text).toContain('deleted_at IS NULL');
    expect(soft?.params).toEqual({ id: user.id });
    const reviewUpdate = orm.find('update', 'Review');
    expect(reviewUpdate?.args[0]).toMatchObject({ userId: user.id });
    expect(reviewUpdate?.args[1]).toEqual({ status: 'removed' });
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

  it('profil yoksa scheduledFor null, kuyruk kaydı yok; depolama ve auth yine temizlenir', async () => {
    const { service, admin, orm } = setup([]);

    await expect(service.requestDeletion(user)).resolves.toMatchObject({ scheduledFor: null });
    expect(orm.calls.find((c) => c.entity === 'DeletionRequest')).toBeUndefined();
    expect(admin.deleteUserFolder).toHaveBeenCalled();
    expect(admin.deleteAuthUser).toHaveBeenCalled();
  });
});
