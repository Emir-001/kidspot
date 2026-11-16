import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseAdminService } from './supabase-admin.service';

const USER = '11111111-2222-4333-8444-555555555555';

type Entry = { name: string; id: string | null };

function withStorage(tree: Record<string, Entry[]>, removeError: Error | null = null) {
  const list = jest.fn(async (prefix: string) => ({ data: tree[prefix] ?? [], error: null }));
  const remove = jest.fn(async (_paths: string[]) => ({ data: [], error: removeError }));
  const from = jest.fn(() => ({ list, remove }));
  const service = new SupabaseAdminService();
  jest.spyOn(service, 'getClient').mockReturnValue({ storage: { from } } as unknown as SupabaseClient);
  return { service, list, remove, from };
}

describe('SupabaseAdminService.deleteUserFolder', () => {
  it('kullanıcı klasörünü özyinelemeli listeleyip tüm dosyaları siler', async () => {
    const { service, remove, from } = withStorage({
      [USER]: [
        { name: 'venue-a', id: null },
        { name: 'venue-b', id: null },
      ],
      [`${USER}/venue-a`]: [{ name: '1.png', id: 'o1' }, { name: '2.jpg', id: 'o2' }],
      [`${USER}/venue-b`]: [{ name: '3.webp', id: 'o3' }],
    });

    await expect(service.deleteUserFolder('review-photos', USER)).resolves.toBe(true);

    expect(from).toHaveBeenCalledWith('review-photos');
    expect(remove).toHaveBeenCalledTimes(1);
    expect([...remove.mock.calls[0][0]].sort()).toEqual([
      `${USER}/venue-a/1.png`,
      `${USER}/venue-a/2.jpg`,
      `${USER}/venue-b/3.webp`,
    ]);
  });

  it('klasör boşsa remove çağrılmaz ve true döner', async () => {
    const { service, remove } = withStorage({});
    await expect(service.deleteUserFolder('review-photos', USER)).resolves.toBe(true);
    expect(remove).not.toHaveBeenCalled();
  });

  it('storage hatasında fırlatmaz, false döner (purge job tekrar dener)', async () => {
    const { service } = withStorage({ [USER]: [{ name: 'x.png', id: 'o1' }] }, new Error('boom'));
    await expect(service.deleteUserFolder('review-photos', USER)).resolves.toBe(false);
  });

  it('service role yapılandırılmamışsa false döner', async () => {
    const service = new SupabaseAdminService();
    const env = process.env;
    process.env = { ...env, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' };
    try {
      await expect(service.deleteUserFolder('review-photos', USER)).resolves.toBe(false);
    } finally {
      process.env = env;
    }
  });
});
