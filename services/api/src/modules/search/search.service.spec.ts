import type { DataSource } from 'typeorm';
import { createOrm, type OrmCall } from '../../../test/orm-mock';
import { Venue } from '../../database/entities';
import { SearchService } from './search.service';

function setup(handler: (call: OrmCall) => unknown = () => undefined) {
  const orm = createOrm(handler);
  const repo = (orm.dataSource as DataSource).getRepository(Venue);
  return { service: new SearchService(repo), orm };
}

describe('SearchService.search', () => {
  it('kelime başına önek tsquery bağlar; eşleşme ve sıralama aynı :q ile to_tsquery kullanır', async () => {
    const { service, orm } = setup();

    await service.search({ q: 'Minik  kaşif', limit: 20 });

    const call = orm.find('getRawMany', 'Venue') as OrmCall;
    expect(call.text).toContain("v.searchVector @@ to_tsquery('simple', :q)");
    expect(call.text).toContain("ts_rank(v.searchVector, to_tsquery('simple', :q))");
    expect(call.text).not.toContain('websearch_to_tsquery');
    expect(call.params.q).toBe('Minik:* & kaşif:*');
  });

  it('operatörleri temizlenmiş değeri bağlar, ham girdiyi SQL\'e koymaz', async () => {
    const { service, orm } = setup();

    await service.search({ q: "a&b'):*" });

    const call = orm.find('getRawMany', 'Venue') as OrmCall;
    expect(call.params.q).toBe('a:* & b:*');
    expect(call.text).not.toContain("a&b'):*");
  });

  it('harf/rakam içermeyen sorguda veritabanına gitmeden boş sonuç döner', async () => {
    const { service, orm } = setup();

    const result = await service.search({ q: "'):*" });

    expect(result).toEqual({ query: "'):*", items: [] });
    expect(orm.find('getRawMany', 'Venue')).toBeUndefined();
  });

  it('yanıtta kullanıcının yazdığı sorguyu ve sayısal rank değerini döndürür', async () => {
    const { service } = setup((call) =>
      call.op === 'getRawMany'
        ? [{ id: 'v1', name: 'Minik Kaşifler Müzesi', average_rating: '4.5', rank: '0.06', review_count: 3 }]
        : undefined,
    );

    const result = await service.search({ q: 'müze' });

    expect(result.query).toBe('müze');
    expect(result.items[0]).toMatchObject({ id: 'v1', averageRating: 4.5, rank: 0.06 });
  });
});
