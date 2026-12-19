import { describe, expect, it } from 'vitest';
import { AccountApiError, type AccountErrorKind } from './account-api';
import {
  buildCreateBody,
  buildUpdateBody,
  classifyVenueError,
  emptyVenueValues,
  editableVenueFromApi,
  firstInvalidField,
  hasChanges,
  isValidWebsite,
  myVenuesFromApi,
  normalizeWebsite,
  validateVenue,
  VENUE_LIMITS,
  type VenueFormValues,
} from './venue-form';

/** A form that passes every check on create (location included). */
function validValues(overrides: Partial<VenueFormValues> = {}): VenueFormValues {
  return {
    ...emptyVenueValues(),
    name: 'Güneş Oyun Parkı',
    venueType: 'playground',
    lat: 41.0082,
    lng: 28.9784,
    address: 'Atatürk Caddesi No: 12',
    city: 'İstanbul',
    ...overrides,
  };
}

describe('VENUE_LIMITS', () => {
  it('matches the API DTO limits', () => {
    expect(VENUE_LIMITS).toMatchObject({
      nameMin: 2,
      nameMax: 255,
      descriptionMax: 4000,
      ageMin: 0,
      ageMax: 18,
      addressMin: 5,
      addressMax: 500,
      cityMin: 2,
      cityMax: 100,
      phoneMax: 32,
    });
  });
});

describe('validateVenue', () => {
  it('accepts a complete venue', () => {
    expect(validateVenue(validValues())).toEqual({});
  });

  it('reports every required field for an empty form', () => {
    expect(validateVenue(emptyVenueValues())).toEqual({
      name: 'nameRequired',
      venueType: 'typeRequired',
      location: 'locationRequired',
      address: 'addressRequired',
      city: 'cityRequired',
    });
  });

  describe('name (2–255 characters, trimmed)', () => {
    it('requires a name', () => {
      expect(validateVenue(validValues({ name: '   ' })).name).toBe('nameRequired');
    });

    it('rejects a single character and accepts two', () => {
      expect(validateVenue(validValues({ name: 'a' })).name).toBe('nameTooShort');
      expect(validateVenue(validValues({ name: 'ab' })).name).toBeUndefined();
    });

    it('accepts 255 characters and rejects 256', () => {
      expect(validateVenue(validValues({ name: 'a'.repeat(255) })).name).toBeUndefined();
      expect(validateVenue(validValues({ name: 'a'.repeat(256) })).name).toBe('nameTooLong');
    });

    it('does not count surrounding spaces toward the minimum', () => {
      expect(validateVenue(validValues({ name: ' a ' })).name).toBe('nameTooShort');
    });
  });

  describe('venue type', () => {
    it('requires a type from the known list', () => {
      expect(validateVenue(validValues({ venueType: '' })).venueType).toBe('typeRequired');
      expect(validateVenue(validValues({ venueType: 'hotel' as VenueFormValues['venueType'] })).venueType).toBe(
        'typeRequired',
      );
      expect(validateVenue(validValues({ venueType: 'park' })).venueType).toBeUndefined();
    });
  });

  describe('description (at most 4000 characters)', () => {
    it('accepts 4000 characters and rejects 4001', () => {
      expect(validateVenue(validValues({ description: 'a'.repeat(4000) })).description).toBeUndefined();
      expect(validateVenue(validValues({ description: 'a'.repeat(4001) })).description).toBe('descriptionTooLong');
    });

    it('is optional', () => {
      expect(validateVenue(validValues({ description: '' })).description).toBeUndefined();
    });
  });

  describe('age range (integers 0–18, min not above max)', () => {
    it('accepts the bounds 0 and 18', () => {
      expect(validateVenue(validValues({ ageMin: 0, ageMax: 0 }))).toEqual({});
      expect(validateVenue(validValues({ ageMin: 18, ageMax: 18 }))).toEqual({});
    });

    it('rejects ages below 0 or above 18', () => {
      expect(validateVenue(validValues({ ageMin: -1 })).ageMin).toBe('ageInvalid');
      expect(validateVenue(validValues({ ageMax: 19 })).ageMax).toBe('ageInvalid');
    });

    it('rejects non-integer ages', () => {
      expect(validateVenue(validValues({ ageMin: 1.5 })).ageMin).toBe('ageInvalid');
    });

    it('rejects a minimum greater than the maximum on the maximum field', () => {
      const errors = validateVenue(validValues({ ageMin: 10, ageMax: 9 }));
      expect(errors.ageMax).toBe('ageOrder');
      expect(errors.ageMin).toBeUndefined();
    });

    it('allows equal minimum and maximum', () => {
      expect(validateVenue(validValues({ ageMin: 5, ageMax: 5 })).ageMax).toBeUndefined();
    });

    it('does not report an order error when the maximum is itself invalid', () => {
      const errors = validateVenue(validValues({ ageMin: 20, ageMax: 5 }));
      expect(errors.ageMin).toBe('ageInvalid');
      expect(errors.ageMax).toBeUndefined();
    });
  });

  describe('location', () => {
    it('requires a picked point on create', () => {
      expect(validateVenue(validValues({ lat: null, lng: null })).location).toBe('locationRequired');
      expect(validateVenue(validValues({ lat: 41, lng: null })).location).toBe('locationRequired');
    });

    it('accepts the coordinate bounds and rejects values just outside them', () => {
      expect(validateVenue(validValues({ lat: 90, lng: 180 })).location).toBeUndefined();
      expect(validateVenue(validValues({ lat: -90, lng: -180 })).location).toBeUndefined();
      expect(validateVenue(validValues({ lat: 90.000001, lng: 0 })).location).toBe('locationRequired');
      expect(validateVenue(validValues({ lat: 0, lng: 180.5 })).location).toBe('locationRequired');
    });

    it('rejects non-finite coordinates', () => {
      expect(validateVenue(validValues({ lat: Number.NaN, lng: 10 })).location).toBe('locationRequired');
      expect(validateVenue(validValues({ lat: 10, lng: Number.POSITIVE_INFINITY })).location).toBe('locationRequired');
    });

    it('is not required on edit (requireLocation: false)', () => {
      expect(validateVenue(validValues({ lat: null, lng: null }), { requireLocation: false }).location).toBeUndefined();
    });
  });

  describe('address (5–500 characters, trimmed)', () => {
    it('requires an address', () => {
      expect(validateVenue(validValues({ address: '  ' })).address).toBe('addressRequired');
    });

    it('rejects 4 characters and accepts 5', () => {
      expect(validateVenue(validValues({ address: 'abcd' })).address).toBe('addressTooShort');
      expect(validateVenue(validValues({ address: 'abcde' })).address).toBeUndefined();
    });

    it('accepts 500 characters and rejects 501', () => {
      expect(validateVenue(validValues({ address: 'a'.repeat(500) })).address).toBeUndefined();
      expect(validateVenue(validValues({ address: 'a'.repeat(501) })).address).toBe('addressTooLong');
    });
  });

  describe('city (2–100 characters, trimmed)', () => {
    it('requires a city', () => {
      expect(validateVenue(validValues({ city: '' })).city).toBe('cityRequired');
    });

    it('rejects 1 character and accepts 2', () => {
      expect(validateVenue(validValues({ city: 'A' })).city).toBe('cityTooShort');
      expect(validateVenue(validValues({ city: 'Ankara' })).city).toBeUndefined();
    });

    it('accepts 100 characters and rejects 101', () => {
      expect(validateVenue(validValues({ city: 'a'.repeat(100) })).city).toBeUndefined();
      expect(validateVenue(validValues({ city: 'a'.repeat(101) })).city).toBe('cityTooLong');
    });
  });

  describe('country (two letters)', () => {
    it('accepts two letters and normalises case before checking', () => {
      expect(validateVenue(validValues({ country: 'TR' })).country).toBeUndefined();
      expect(validateVenue(validValues({ country: 'tr' })).country).toBeUndefined();
      expect(validateVenue(validValues({ country: ' TR ' })).country).toBeUndefined();
    });

    it('rejects three letters, one letter, digits and empty values', () => {
      expect(validateVenue(validValues({ country: 'TUR' })).country).toBe('countryInvalid');
      expect(validateVenue(validValues({ country: 'T' })).country).toBe('countryInvalid');
      expect(validateVenue(validValues({ country: 'T1' })).country).toBe('countryInvalid');
      expect(validateVenue(validValues({ country: '' })).country).toBe('countryInvalid');
    });
  });

  describe('phone (optional, at most 32 characters, digits and + ( ) - space)', () => {
    it('accepts common formats', () => {
      expect(validateVenue(validValues({ phone: '+90 532 123 45 67' })).phone).toBeUndefined();
      expect(validateVenue(validValues({ phone: '0212 555 12 34' })).phone).toBeUndefined();
      expect(validateVenue(validValues({ phone: '+90 (212) 555-1234' })).phone).toBeUndefined();
    });

    it('is optional', () => {
      expect(validateVenue(validValues({ phone: '' })).phone).toBeUndefined();
    });

    it('rejects letters and a plus sign that is not leading', () => {
      expect(validateVenue(validValues({ phone: 'telefon yok' })).phone).toBe('phoneInvalid');
      expect(validateVenue(validValues({ phone: '90+532 123 45' })).phone).toBe('phoneInvalid');
    });

    it('requires at least 5 allowed characters', () => {
      expect(validateVenue(validValues({ phone: '1234' })).phone).toBe('phoneInvalid');
      expect(validateVenue(validValues({ phone: '12345' })).phone).toBeUndefined();
    });

    it('accepts 32 characters and rejects 33', () => {
      expect(validateVenue(validValues({ phone: '1'.repeat(32) })).phone).toBeUndefined();
      expect(validateVenue(validValues({ phone: '1'.repeat(33) })).phone).toBe('phoneTooLong');
    });

    it('reports length before characters', () => {
      expect(validateVenue(validValues({ phone: 'x'.repeat(33) })).phone).toBe('phoneTooLong');
    });
  });

  describe('website (http or https, with or without protocol)', () => {
    it('accepts http and https URLs', () => {
      expect(validateVenue(validValues({ website: 'https://ornek.com' })).website).toBeUndefined();
      expect(validateVenue(validValues({ website: 'http://ornek.com/yol?x=1' })).website).toBeUndefined();
    });

    it('accepts a website without protocol by adding https://', () => {
      expect(validateVenue(validValues({ website: 'ornek.com' })).website).toBeUndefined();
      expect(validateVenue(validValues({ website: 'www.ornek.com.tr' })).website).toBeUndefined();
    });

    it('is optional', () => {
      expect(validateVenue(validValues({ website: '' })).website).toBeUndefined();
    });

    it('rejects non-http schemes', () => {
      expect(validateVenue(validValues({ website: 'ftp://ornek.com' })).website).toBe('websiteInvalid');
      expect(validateVenue(validValues({ website: 'javascript:alert(1)' })).website).toBe('websiteInvalid');
    });

    it('rejects hosts without a dotted domain', () => {
      expect(validateVenue(validValues({ website: 'https://localhost' })).website).toBe('websiteInvalid');
      expect(validateVenue(validValues({ website: 'ornek' })).website).toBe('websiteInvalid');
    });

    it('accepts 500 characters and rejects 501 (after adding the protocol)', () => {
      const prefix = 'https://ornek.com/';
      expect(validateVenue(validValues({ website: prefix + 'a'.repeat(500 - prefix.length) })).website).toBeUndefined();
      expect(validateVenue(validValues({ website: prefix + 'a'.repeat(501 - prefix.length) })).website).toBe(
        'websiteTooLong',
      );
    });
  });

  it('returns the first invalid field in screen order', () => {
    const errors = validateVenue(validValues({ name: '', city: '', ageMax: 30 }));
    expect(firstInvalidField(errors)).toBe('name');
    expect(firstInvalidField(validateVenue(validValues()))).toBeNull();
    expect(firstInvalidField({ city: 'cityRequired', address: 'addressRequired' })).toBe('address');
  });
});

describe('normalizeWebsite and isValidWebsite', () => {
  it('keeps an existing http(s) URL and prefixes a bare host with https://', () => {
    expect(normalizeWebsite(' https://ornek.com ')).toBe('https://ornek.com');
    expect(normalizeWebsite('ornek.com')).toBe('https://ornek.com');
    expect(normalizeWebsite('')).toBe('');
    expect(normalizeWebsite('   ')).toBe('');
  });

  it('accepts only http and https with a dotted host', () => {
    expect(isValidWebsite('https://ornek.com')).toBe(true);
    expect(isValidWebsite('http://ornek.com')).toBe(true);
    expect(isValidWebsite('ftp://ornek.com')).toBe(false);
    expect(isValidWebsite('https://localhost')).toBe(false);
    expect(isValidWebsite('not a url')).toBe(false);
  });
});

describe('buildCreateBody', () => {
  it('omits optional fields that are empty', () => {
    const body = buildCreateBody(validValues());
    expect(body).not.toHaveProperty('description');
    expect(body).not.toHaveProperty('phone');
    expect(body).not.toHaveProperty('website');
  });

  it('keeps optional fields when they are filled', () => {
    const body = buildCreateBody(
      validValues({ description: 'Kapalı alan', phone: '+90 212 555 12 34', website: 'ornek.com' }),
    );
    expect(body).toMatchObject({
      description: 'Kapalı alan',
      phone: '+90 212 555 12 34',
      website: 'https://ornek.com',
    });
  });

  it('trims text fields', () => {
    const body = buildCreateBody(
      validValues({
        name: '  Güneş Oyun Parkı  ',
        description: '  Kapalı alan  ',
        address: '  Atatürk Caddesi No: 12  ',
        city: '  İstanbul ',
        phone: ' +90 212 555 12 34 ',
      }),
    );
    expect(body).toMatchObject({
      name: 'Güneş Oyun Parkı',
      description: 'Kapalı alan',
      address: 'Atatürk Caddesi No: 12',
      city: 'İstanbul',
      phone: '+90 212 555 12 34',
    });
  });

  it('uppercases the country code', () => {
    expect(buildCreateBody(validValues({ country: ' tr ' })).country).toBe('TR');
  });

  it('adds https:// to a website without protocol', () => {
    expect(buildCreateBody(validValues({ website: 'ornek.com/menu' })).website).toBe('https://ornek.com/menu');
  });

  it('sends coordinates, age range, price, type and amenities', () => {
    const body = buildCreateBody(
      validValues({
        ageMin: 3,
        ageMax: 9,
        priceRange: 'free',
        amenities: { ...emptyVenueValues().amenities, hasParking: true, isOutdoor: true },
      }),
    );
    expect(body).toMatchObject({
      venueType: 'playground',
      lat: 41.0082,
      lng: 28.9784,
      ageMin: 3,
      ageMax: 9,
      priceRange: 'free',
      hasParking: true,
      isOutdoor: true,
      hasWc: true,
      isIndoor: true,
    });
  });
});

describe('buildUpdateBody', () => {
  const initial = validValues({
    description: 'Kapalı alan',
    phone: '+90 212 555 12 34',
    website: 'https://ornek.com',
  });
  const VERSION = 4;

  it('sends only the version when nothing changed', () => {
    const body = buildUpdateBody(initial, { ...initial }, VERSION);
    expect(body).toEqual({ version: VERSION });
    expect(hasChanges(body)).toBe(false);
  });

  it('sends only the changed field together with the version', () => {
    const body = buildUpdateBody(initial, { ...initial, name: 'Yeni Ad' }, VERSION);
    expect(body).toEqual({ version: VERSION, name: 'Yeni Ad' });
    expect(hasChanges(body)).toBe(true);
  });

  it('treats a change that only adds surrounding spaces as no change', () => {
    const body = buildUpdateBody(initial, { ...initial, name: `  ${initial.name}  `, city: ' İstanbul ' }, VERSION);
    expect(body).toEqual({ version: VERSION });
  });

  it('never sends lat or lng, even when they differ', () => {
    const body = buildUpdateBody(initial, { ...initial, lat: 1, lng: 2 }, VERSION);
    expect(body).not.toHaveProperty('lat');
    expect(body).not.toHaveProperty('lng');
    expect(hasChanges(body)).toBe(false);
  });

  it('sends an emptied description, phone or website as null so the API clears it', () => {
    const body = buildUpdateBody(initial, { ...initial, description: '', phone: '', website: '' }, VERSION);
    expect(body).toEqual({ version: VERSION, description: null, phone: null, website: null });
  });

  it('sends a newly filled optional field as its value', () => {
    const empty = validValues();
    const body = buildUpdateBody(empty, { ...empty, website: 'ornek.com', phone: '+90 212 555 12 34' }, VERSION);
    expect(body).toEqual({ version: VERSION, website: 'https://ornek.com', phone: '+90 212 555 12 34' });
  });

  it('compares the uppercased country code, so lowercase input is not a change', () => {
    const body = buildUpdateBody(initial, { ...initial, country: 'tr' }, VERSION);
    expect(body).toEqual({ version: VERSION });
  });

  it('sends a toggled amenity', () => {
    const body = buildUpdateBody(
      initial,
      { ...initial, amenities: { ...initial.amenities, hasBabyChanging: true } },
      VERSION,
    );
    expect(body).toEqual({ version: VERSION, hasBabyChanging: true });
  });

  it('carries the version it was given', () => {
    expect(buildUpdateBody(initial, initial, 17).version).toBe(17);
  });
});

describe('classifyVenueError', () => {
  const apiError = (kind: AccountErrorKind, status: number, code?: string) => new AccountApiError(kind, status, code);

  it('maps 409 version_conflict to versionConflict', () => {
    expect(classifyVenueError(apiError('conflict', 409, 'version_conflict'))).toBe('versionConflict');
  });

  it('does not treat a plain 409 as a version conflict', () => {
    // Plain 409 has no version_conflict code, so it falls back to the generic server error.
    expect(classifyVenueError(apiError('conflict', 409))).toBe('server');
  });

  it('maps 403 to forbidden', () => {
    expect(classifyVenueError(apiError('server', 403))).toBe('forbidden');
  });

  it('maps profile_incomplete to profileIncomplete (also on 403)', () => {
    expect(classifyVenueError(apiError('profileIncomplete', 403, 'profile_incomplete'))).toBe('profileIncomplete');
    expect(classifyVenueError(apiError('profileIncomplete', 400, 'profile_incomplete'))).toBe('profileIncomplete');
  });

  it('maps a network failure to network', () => {
    expect(classifyVenueError(apiError('network', 0))).toBe('network');
  });

  it('maps the remaining API kinds one to one', () => {
    expect(classifyVenueError(apiError('unauthenticated', 401))).toBe('unauthenticated');
    expect(classifyVenueError(apiError('notFound', 404))).toBe('notFound');
    expect(classifyVenueError(apiError('invalid', 400))).toBe('invalid');
    expect(classifyVenueError(apiError('rateLimited', 429))).toBe('rateLimited');
  });

  it('maps unknown errors and non-API errors to server', () => {
    expect(classifyVenueError(apiError('server', 500))).toBe('server');
    expect(classifyVenueError(new Error('boom'))).toBe('server');
    expect(classifyVenueError(undefined)).toBe('server');
  });
});

describe('editableVenueFromApi', () => {
  const api = {
    id: 'v1',
    slug: 'gunes-oyun-parki',
    name: 'Güneş Oyun Parkı',
    description: 'Kapalı alan',
    venueType: 'playground',
    status: 'published',
    version: 3,
    canEdit: true,
    ageMin: 2,
    ageMax: 8,
    lat: 41.0082,
    lng: 28.9784,
    address: 'Atatürk Caddesi No: 12',
    city: 'İstanbul',
    country: 'TR',
    phone: '+90 212 555 12 34',
    website: 'https://ornek.com',
    priceRange: 'low',
    hasWc: false,
    hasBabyChanging: true,
    hasParking: true,
    isAccessible: true,
    isIndoor: false,
    isOutdoor: true,
  };

  it('maps a complete payload', () => {
    const venue = editableVenueFromApi(api);
    expect(venue).toMatchObject({
      id: 'v1',
      slug: 'gunes-oyun-parki',
      name: 'Güneş Oyun Parkı',
      status: 'published',
      version: 3,
      canEdit: true,
    });
    expect(venue?.values).toMatchObject({
      name: 'Güneş Oyun Parkı',
      description: 'Kapalı alan',
      venueType: 'playground',
      ageMin: 2,
      ageMax: 8,
      lat: 41.0082,
      lng: 28.9784,
      country: 'TR',
      priceRange: 'low',
      amenities: {
        hasWc: false,
        hasBabyChanging: true,
        hasParking: true,
        isAccessible: true,
        isIndoor: false,
        isOutdoor: true,
      },
    });
  });

  it('returns null for payloads that are not objects', () => {
    expect(editableVenueFromApi(null)).toBeNull();
    expect(editableVenueFromApi(undefined)).toBeNull();
    expect(editableVenueFromApi('v1')).toBeNull();
    expect(editableVenueFromApi(['v1'])).toBeNull();
  });

  it('returns null when id is missing or empty', () => {
    expect(editableVenueFromApi({ ...api, id: undefined })).toBeNull();
    expect(editableVenueFromApi({ ...api, id: '' })).toBeNull();
    expect(editableVenueFromApi({ ...api, id: 42 })).toBeNull();
  });

  it('returns null when version is missing, fractional or not a number', () => {
    expect(editableVenueFromApi({ ...api, version: undefined })).toBeNull();
    expect(editableVenueFromApi({ ...api, version: 1.5 })).toBeNull();
    expect(editableVenueFromApi({ ...api, version: 'abc' })).toBeNull();
  });

  it('accepts a numeric string version', () => {
    expect(editableVenueFromApi({ ...api, version: '3' })?.version).toBe(3);
  });

  it('falls back to the id when slug is missing', () => {
    expect(editableVenueFromApi({ ...api, slug: undefined })?.slug).toBe('v1');
  });

  it('treats an unknown or missing status as pending', () => {
    expect(editableVenueFromApi({ ...api, status: 'archived' })?.status).toBe('pending');
    expect(editableVenueFromApi({ ...api, status: undefined })?.status).toBe('pending');
    expect(editableVenueFromApi({ ...api, status: 'suspended' })?.status).toBe('suspended');
  });

  it('treats canEdit as true only for the boolean true', () => {
    expect(editableVenueFromApi({ ...api, canEdit: undefined })?.canEdit).toBe(false);
    expect(editableVenueFromApi({ ...api, canEdit: false })?.canEdit).toBe(false);
    expect(editableVenueFromApi({ ...api, canEdit: 'true' })?.canEdit).toBe(false);
    expect(editableVenueFromApi({ ...api, canEdit: true })?.canEdit).toBe(true);
  });

  it('falls back to form defaults for unknown type, price and missing amenities', () => {
    const venue = editableVenueFromApi({ ...api, venueType: 'hotel', priceRange: 'luxury', hasWc: 'yes' });
    expect(venue?.values.venueType).toBe('');
    expect(venue?.values.priceRange).toBe('medium');
    expect(venue?.values.amenities.hasWc).toBe(emptyVenueValues().amenities.hasWc);
  });

  it('uses defaults for missing optional text and age fields', () => {
    const venue = editableVenueFromApi({ id: 'v2', version: 1 });
    expect(venue).toMatchObject({ slug: 'v2', name: '', status: 'pending', canEdit: false });
    expect(venue?.values).toMatchObject({
      name: '',
      description: '',
      venueType: '',
      ageMin: 0,
      ageMax: 12,
      country: 'TR',
      phone: '',
      website: '',
      priceRange: 'medium',
    });
    expect(venue?.values.lat).toBeNaN();
    expect(venue?.values.lng).toBeNaN();
  });

  it('parses numeric strings for coordinates and ages', () => {
    const venue = editableVenueFromApi({ ...api, lat: '41.5', lng: '29', ageMin: '4' });
    expect(venue?.values).toMatchObject({ lat: 41.5, lng: 29, ageMin: 4 });
  });
});

describe('myVenuesFromApi', () => {
  const item = {
    id: 'v1',
    slug: 'gunes-oyun-parki',
    name: 'Güneş Oyun Parkı',
    city: 'İstanbul',
    venueType: 'playground',
    status: 'pending',
    version: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };

  it('reads a bare array and an { items } wrapper', () => {
    expect(myVenuesFromApi([item])).toEqual([item]);
    expect(myVenuesFromApi({ items: [item] })).toEqual([item]);
  });

  it('returns an empty list for unexpected payloads', () => {
    expect(myVenuesFromApi(null)).toEqual([]);
    expect(myVenuesFromApi('venues')).toEqual([]);
    expect(myVenuesFromApi({ items: 'x' })).toEqual([]);
    expect(myVenuesFromApi({})).toEqual([]);
  });

  it('drops entries that are not objects or have no id', () => {
    expect(myVenuesFromApi([null, 'v1', { name: 'Adsız' }, item])).toEqual([item]);
  });

  it('falls back to the id for a missing slug and to safe defaults for other fields', () => {
    const [venue] = myVenuesFromApi([{ id: 'v9' }]);
    expect(venue).toEqual({
      id: 'v9',
      slug: 'v9',
      name: '',
      city: '',
      venueType: 'other',
      status: 'pending',
      version: 1,
      createdAt: '',
      updatedAt: '',
    });
  });

  it('maps unknown venue types to other and unknown statuses to pending', () => {
    const [venue] = myVenuesFromApi([{ ...item, venueType: 'hotel', status: 'archived' }]);
    expect(venue.venueType).toBe('other');
    expect(venue.status).toBe('pending');
  });

  it('keeps a valid status and version from the payload', () => {
    const [venue] = myVenuesFromApi([{ ...item, status: 'published', version: 5 }]);
    expect(venue).toMatchObject({ status: 'published', version: 5 });
  });
});
