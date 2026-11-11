import { describe, expect, it } from 'vitest';
import { slugify, turkishLocative } from './text';

describe('slugify', () => {
  it('transliterates Turkish characters', () => {
    expect(slugify('Minik Kâşifler İzmir ÇOCUK Ağacı')).toBe('minik-kasifler-izmir-cocuk-agaci');
    expect(slugify('  Zıp Zıp / Oyun  Atölyesi ')).toBe('zip-zip-oyun-atolyesi');
  });
});

describe('turkishLocative', () => {
  it.each([
    ['İstanbul', "İstanbul'da"],
    ['Istanbul', "Istanbul'da"],
    ['İzmir', "İzmir'de"],
    ['Bursa', "Bursa'da"],
    ['Antalya', "Antalya'da"],
    ['Eskişehir', "Eskişehir'de"],
    ['Kars', "Kars'ta"],
    ['Berlin', "Berlin'de"],
    ['London', "London'da"],
  ])('%s → %s', (name, expected) => {
    expect(turkishLocative(name)).toBe(expected);
  });
});
