import { describe, expect, it } from 'vitest';
import { cityDisplayName, slugify, turkishLocative } from './text';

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
    ['İZMİR', "İZMİR'de"],
    ['ISPARTA', "ISPARTA'da"],
    ['Iğdır', "Iğdır'da"],
    ['Sinop', "Sinop'ta"],
    ['Uşak', "Uşak'ta"],
    ['Hakkâri', "Hakkâri'de"],
    ['Paris', "Paris'te"],
    ['  Kayseri ', "Kayseri'de"],
  ])('%s → %s', (name, expected) => {
    expect(turkishLocative(name)).toBe(expected);
  });
});

describe('cityDisplayName', () => {
  it('keeps Turkish spelling in Turkish and drops the dotted capital in English', () => {
    expect(cityDisplayName('İstanbul', 'tr')).toBe('İstanbul');
    expect(cityDisplayName('İstanbul', 'en')).toBe('Istanbul');
    expect(cityDisplayName('İzmir', 'en')).toBe('Izmir');
    expect(cityDisplayName('Eskişehir', 'en')).toBe('Eskişehir');
  });
});
