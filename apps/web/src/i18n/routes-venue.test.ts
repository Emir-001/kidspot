import { describe, expect, it } from 'vitest';
import { routes, switchLocalePath } from './routes';

describe('owner venue routes', () => {
  it('builds the add-venue page for each locale', () => {
    expect(routes('tr').addVenue).toBe('/mekan-ekle');
    expect(routes('en').addVenue).toBe('/en/add-venue');
  });

  it('builds the venue edit page for each locale', () => {
    expect(routes('tr').venueEdit('gunes-park')).toBe('/mekan/gunes-park/duzenle');
    expect(routes('en').venueEdit('gunes-park')).toBe('/en/venue/gunes-park/edit');
  });
});

describe('switchLocalePath for owner pages', () => {
  it('switches the add-venue page from Turkish to English', () => {
    expect(switchLocalePath('/mekan-ekle', 'en')).toBe('/en/add-venue');
  });

  it('switches the add-venue page from English to Turkish', () => {
    expect(switchLocalePath('/en/add-venue', 'tr')).toBe('/mekan-ekle');
  });

  it('switches the edit page from Turkish to English', () => {
    expect(switchLocalePath('/mekan/gunes-park/duzenle', 'en')).toBe('/en/venue/gunes-park/edit');
  });

  it('switches the edit page from English to Turkish', () => {
    expect(switchLocalePath('/en/venue/gunes-park/edit', 'tr')).toBe('/mekan/gunes-park/duzenle');
  });

  it('keeps the same locale unchanged', () => {
    expect(switchLocalePath('/mekan/gunes-park/duzenle', 'tr')).toBe('/mekan/gunes-park/duzenle');
    expect(switchLocalePath('/en/venue/gunes-park/edit', 'en')).toBe('/en/venue/gunes-park/edit');
  });

  it('round-trips the edit page through both locales', () => {
    const tr = '/mekan/kapali-oyun-alani/duzenle';
    expect(switchLocalePath(switchLocalePath(tr, 'en'), 'tr')).toBe(tr);
  });

  it('keeps the venue detail page mapping (no edit segment)', () => {
    expect(switchLocalePath('/mekan/gunes-park', 'en')).toBe('/en/venue/gunes-park');
    expect(switchLocalePath('/en/venue/gunes-park', 'tr')).toBe('/mekan/gunes-park');
  });

  it('encodes a slug that needs escaping', () => {
    expect(switchLocalePath('/mekan/a%20b/duzenle', 'en')).toBe('/en/venue/a%20b/edit');
  });
});
