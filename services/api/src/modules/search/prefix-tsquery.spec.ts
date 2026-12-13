import { MAX_PREFIX_TERMS, toPrefixTsquery } from './prefix-tsquery';

describe('toPrefixTsquery', () => {
  it('her kelimeyi önek terimine çevirip AND ile bağlar', () => {
    expect(toPrefixTsquery('müze')).toBe('müze:*');
    expect(toPrefixTsquery('oyun park')).toBe('oyun:* & park:*');
  });

  it('Türkçe harfleri ve büyük harfleri olduğu gibi korur (küçültmeyi Postgres yapar)', () => {
    expect(toPrefixTsquery('İstanbul KAŞİFLER ığüşöç')).toBe('İstanbul:* & KAŞİFLER:* & ığüşöç:*');
  });

  it('rakamları ve harf-rakam karışık kelimeleri korur', () => {
    expect(toPrefixTsquery('3d sinema 2')).toBe('3d:* & sinema:* & 2:*');
  });

  it('tsquery operatörlerini ayraç sayar, sözdizimine sızdırmaz', () => {
    expect(toPrefixTsquery('a&b')).toBe('a:* & b:*');
    expect(toPrefixTsquery("park | !kafe <-> (müze:*) <2> 'x' \\ y")).toBe(
      'park:* & kafe:* & müze:* & 2:* & x:* & y:*',
    );
  });

  it('kesme işaretinde kelimeyi böler (vektör de aynı biçimde böler)', () => {
    expect(toPrefixTsquery("İstanbul'da")).toBe('İstanbul:* & da:*');
  });

  it('harf/rakam kalmazsa null döner', () => {
    expect(toPrefixTsquery('')).toBeNull();
    expect(toPrefixTsquery('   ')).toBeNull();
    expect(toPrefixTsquery("'):*")).toBeNull();
    expect(toPrefixTsquery('!! && || () <-> \\ ""')).toBeNull();
  });

  it('çoklu boşlukları, sekme ve satır sonlarını tek ayraç sayar', () => {
    expect(toPrefixTsquery('  minik \t\n  kaşif   ')).toBe('minik:* & kaşif:*');
  });

  it('ayrışmış (NFD) girdiyi birleşik (NFC) biçime getirir', () => {
    expect(toPrefixTsquery('mu\u0308ze')).toBe('m\u00fcze:*');
  });

  it(`en fazla ${MAX_PREFIX_TERMS} terim üretir`, () => {
    const words = Array.from({ length: 50 }, (_, i) => `k${i}`);
    const result = toPrefixTsquery(words.join(' ')) as string;

    expect(result.split(' & ')).toEqual(words.slice(0, MAX_PREFIX_TERMS).map((w) => `${w}:*`));
  });

  it('çok uzun girdide yalnızca harf/rakam ve önek sözdizimi üretir', () => {
    const result = toPrefixTsquery(`${"a'&|!:*()<>\\".repeat(500)} müze`) as string;

    expect(result.split(' & ')).toHaveLength(MAX_PREFIX_TERMS);
    expect(result).toMatch(/^[\p{L}\p{M}\p{N}]+:\*( & [\p{L}\p{M}\p{N}]+:\*)*$/u);
  });
});
