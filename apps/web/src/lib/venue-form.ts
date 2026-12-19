/**
 * Owner venue form rules. Mirrors the API DTOs:
 * `services/api/src/modules/venues/dto/create-venue.dto.ts` (POST /venues) and
 * `update-venue.dto.ts` (PATCH /venues/:id, `version` required, lat/lng fixed).
 * Pure functions only, so validation and payload building are unit-testable.
 */
import type { MyVenueItem, VenueStatus } from '@kidspot/shared-types';
import { AccountApiError } from './account-api';
import { PRICE_RANGES, VENUE_TYPES } from './venue-meta';
import type { PriceRange, VenueType } from './types';

export const VENUE_LIMITS = {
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
  websiteMax: 500,
} as const;

export const AMENITY_KEYS = ['hasWc', 'hasBabyChanging', 'hasParking', 'isAccessible', 'isIndoor', 'isOutdoor'] as const;
export type AmenityKey = (typeof AMENITY_KEYS)[number];

export interface VenueFormValues {
  name: string;
  description: string;
  /** `''` until the owner picks one. */
  venueType: VenueType | '';
  ageMin: number;
  ageMax: number;
  /** `null` until a point is picked on the map. */
  lat: number | null;
  lng: number | null;
  address: string;
  city: string;
  country: string;
  phone: string;
  website: string;
  priceRange: PriceRange;
  amenities: Record<AmenityKey, boolean>;
}

/** Same defaults the API applies when a field is omitted on create. */
export function emptyVenueValues(): VenueFormValues {
  return {
    name: '',
    description: '',
    venueType: '',
    ageMin: 0,
    ageMax: 12,
    lat: null,
    lng: null,
    address: '',
    city: '',
    country: 'TR',
    phone: '',
    website: '',
    priceRange: 'medium',
    amenities: {
      hasWc: true,
      hasBabyChanging: false,
      hasParking: false,
      isAccessible: false,
      isIndoor: true,
      isOutdoor: false,
    },
  };
}

export type VenueField =
  | 'name'
  | 'venueType'
  | 'description'
  | 'ageMin'
  | 'ageMax'
  | 'location'
  | 'address'
  | 'city'
  | 'country'
  | 'phone'
  | 'website';

/** Order of the fields on screen: the first invalid one gets focus. */
export const VENUE_FIELD_ORDER: readonly VenueField[] = [
  'name',
  'venueType',
  'description',
  'ageMin',
  'ageMax',
  'location',
  'address',
  'city',
  'country',
  'phone',
  'website',
];

export type VenueFieldError =
  | 'nameRequired'
  | 'nameTooShort'
  | 'nameTooLong'
  | 'typeRequired'
  | 'descriptionTooLong'
  | 'ageInvalid'
  | 'ageOrder'
  | 'locationRequired'
  | 'addressRequired'
  | 'addressTooShort'
  | 'addressTooLong'
  | 'cityRequired'
  | 'cityTooShort'
  | 'cityTooLong'
  | 'countryInvalid'
  | 'phoneTooLong'
  | 'phoneInvalid'
  | 'websiteInvalid'
  | 'websiteTooLong';

export type VenueErrors = Partial<Record<VenueField, VenueFieldError>>;

const isAge = (n: number) => Number.isInteger(n) && n >= VENUE_LIMITS.ageMin && n <= VENUE_LIMITS.ageMax;

/** `example.com` → `https://example.com`; empty stays empty. */
export function normalizeWebsite(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
}

/** http(s) URL with a dotted host, like class-validator's `IsUrl({ require_protocol: true })`. */
export function isValidWebsite(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && /\.[a-z]{2,}$/i.test(url.hostname);
  } catch {
    return false;
  }
}

function lengthError<E extends VenueFieldError>(
  value: string,
  min: number,
  max: number,
  [required, tooShort, tooLong]: [E, E, E],
): E | undefined {
  if (value.length === 0) return required;
  if (value.length < min) return tooShort;
  if (value.length > max) return tooLong;
  return undefined;
}

/**
 * Client-side checks before sending. `requireLocation` is false on edit
 * (the location is fixed and not sent).
 */
export function validateVenue(values: VenueFormValues, { requireLocation = true } = {}): VenueErrors {
  const errors: VenueErrors = {};
  const L = VENUE_LIMITS;

  const name = lengthError(values.name.trim(), L.nameMin, L.nameMax, ['nameRequired', 'nameTooShort', 'nameTooLong']);
  if (name) errors.name = name;
  if (!values.venueType || !(VENUE_TYPES as readonly string[]).includes(values.venueType)) errors.venueType = 'typeRequired';
  if (values.description.trim().length > L.descriptionMax) errors.description = 'descriptionTooLong';

  if (!isAge(values.ageMin)) errors.ageMin = 'ageInvalid';
  if (!isAge(values.ageMax)) errors.ageMax = 'ageInvalid';
  else if (isAge(values.ageMin) && values.ageMin > values.ageMax) errors.ageMax = 'ageOrder';

  if (requireLocation) {
    const { lat, lng } = values;
    const valid =
      lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    if (!valid) errors.location = 'locationRequired';
  }

  const address = lengthError(values.address.trim(), L.addressMin, L.addressMax, [
    'addressRequired',
    'addressTooShort',
    'addressTooLong',
  ]);
  if (address) errors.address = address;
  const city = lengthError(values.city.trim(), L.cityMin, L.cityMax, ['cityRequired', 'cityTooShort', 'cityTooLong']);
  if (city) errors.city = city;
  if (!/^[A-Z]{2}$/.test(values.country.trim().toUpperCase())) errors.country = 'countryInvalid';

  const phone = values.phone.trim();
  if (phone.length > L.phoneMax) errors.phone = 'phoneTooLong';
  else if (phone && !/^\+?[0-9 ()-]{5,}$/.test(phone)) errors.phone = 'phoneInvalid';

  const website = normalizeWebsite(values.website);
  if (website.length > L.websiteMax) errors.website = 'websiteTooLong';
  else if (website && !isValidWebsite(website)) errors.website = 'websiteInvalid';

  return errors;
}

/** Fixed 6-decimal display (locale-independent, as typed in map apps). */
export function formatCoordinate(value: number): string {
  return value.toFixed(6);
}

export function firstInvalidField(errors: VenueErrors): VenueField | null {
  return VENUE_FIELD_ORDER.find((field) => errors[field]) ?? null;
}

/** `POST /venues` body. */
export interface CreateVenueBody {
  name: string;
  description?: string;
  venueType: VenueType;
  ageMin: number;
  ageMax: number;
  lat: number;
  lng: number;
  address: string;
  city: string;
  country: string;
  phone?: string;
  website?: string;
  priceRange: PriceRange;
  hasParking: boolean;
  hasWc: boolean;
  hasBabyChanging: boolean;
  isAccessible: boolean;
  isIndoor: boolean;
  isOutdoor: boolean;
}

/** `PATCH /venues/:id` body: only changed fields + the loaded `version`. */
export type UpdateVenueBody = { version: number } & Partial<
  Omit<CreateVenueBody, 'lat' | 'lng' | 'description' | 'phone' | 'website'> & {
    /** `null` clears the column. */
    description: string | null;
    phone: string | null;
    website: string | null;
  }
>;

/** Trimmed values as they would be sent (shared by create and the edit diff). */
function cleaned(values: VenueFormValues) {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    venueType: values.venueType as VenueType,
    ageMin: values.ageMin,
    ageMax: values.ageMax,
    address: values.address.trim(),
    city: values.city.trim(),
    country: values.country.trim().toUpperCase(),
    phone: values.phone.trim(),
    website: normalizeWebsite(values.website),
    priceRange: values.priceRange,
    ...values.amenities,
  };
}

/** Assumes `validateVenue(values)` returned no errors. */
export function buildCreateBody(values: VenueFormValues): CreateVenueBody {
  const { description, phone, website, ...rest } = cleaned(values);
  return {
    ...rest,
    lat: values.lat as number,
    lng: values.lng as number,
    ...(description ? { description } : {}),
    ...(phone ? { phone } : {}),
    ...(website ? { website } : {}),
  };
}

const NULLABLE = new Set(['description', 'phone', 'website']);

/**
 * Diff of `values` against what was loaded. Location is never sent (the API
 * rejects lat/lng changes). An emptied description/phone/website is sent as
 * `null` so the API clears it. Always carries `version` for optimistic locking.
 */
export function buildUpdateBody(initial: VenueFormValues, values: VenueFormValues, version: number): UpdateVenueBody {
  const before = cleaned(initial) as Record<string, unknown>;
  const after = cleaned(values) as Record<string, unknown>;
  const body: Record<string, unknown> = { version };
  for (const key of Object.keys(after)) {
    if (after[key] === before[key]) continue;
    body[key] = NULLABLE.has(key) && after[key] === '' ? null : after[key];
  }
  return body as UpdateVenueBody;
}

/** True when the edit body carries no field change. */
export function hasChanges(body: UpdateVenueBody): boolean {
  return Object.keys(body).some((key) => key !== 'version');
}

// --- API payloads -----------------------------------------------------------

export type { MyVenueItem, VenueStatus };
const STATUSES: readonly VenueStatus[] = ['draft', 'pending', 'published', 'suspended'];

/** Venue as the editor needs it, read defensively from `GET /venues/:idOrSlug`. */
export interface EditableVenue {
  id: string;
  slug: string;
  name: string;
  status: VenueStatus;
  version: number;
  canEdit: boolean;
  values: VenueFormValues;
}

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const numOr = (v: unknown, fallback: number) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
};
const status = (v: unknown): VenueStatus => (STATUSES as readonly unknown[]).includes(v) ? (v as VenueStatus) : 'pending';

export function editableVenueFromApi(raw: unknown): EditableVenue | null {
  if (!isObject(raw)) return null;
  const id = text(raw.id);
  const version = numOr(raw.version, NaN);
  if (!id || !Number.isInteger(version)) return null;
  const defaults = emptyVenueValues();
  const type = text(raw.venueType);
  const price = text(raw.priceRange);
  const flag = (key: AmenityKey) => (typeof raw[key] === 'boolean' ? (raw[key] as boolean) : defaults.amenities[key]);
  return {
    id,
    slug: text(raw.slug) || id,
    name: text(raw.name),
    status: status(raw.status),
    version,
    canEdit: raw.canEdit === true,
    values: {
      name: text(raw.name),
      description: text(raw.description),
      venueType: (VENUE_TYPES as readonly string[]).includes(type) ? (type as VenueType) : '',
      ageMin: numOr(raw.ageMin, defaults.ageMin),
      ageMax: numOr(raw.ageMax, defaults.ageMax),
      lat: numOr(raw.lat, NaN),
      lng: numOr(raw.lng, NaN),
      address: text(raw.address),
      city: text(raw.city),
      country: text(raw.country) || defaults.country,
      phone: text(raw.phone),
      website: text(raw.website),
      priceRange: (PRICE_RANGES as readonly string[]).includes(price) ? (price as PriceRange) : defaults.priceRange,
      amenities: Object.fromEntries(AMENITY_KEYS.map((key) => [key, flag(key)])) as Record<AmenityKey, boolean>,
    },
  };
}

/** `GET /users/me/venues` items, read defensively. */
export function myVenuesFromApi(payload: unknown): MyVenueItem[] {
  const list = Array.isArray(payload) ? payload : isObject(payload) && Array.isArray(payload.items) ? payload.items : [];
  return list.flatMap((raw): MyVenueItem[] => {
    if (!isObject(raw) || !text(raw.id)) return [];
    const type = text(raw.venueType);
    return [
      {
        id: text(raw.id),
        slug: text(raw.slug) || text(raw.id),
        name: text(raw.name),
        city: text(raw.city),
        venueType: (VENUE_TYPES as readonly string[]).includes(type) ? (type as VenueType) : 'other',
        status: status(raw.status),
        version: numOr(raw.version, 1),
        createdAt: text(raw.createdAt),
        updatedAt: text(raw.updatedAt),
      },
    ];
  });
}

// --- Submit errors ----------------------------------------------------------

export type VenueSubmitError =
  /** 409 `version_conflict`: someone saved since this form was loaded. */
  | 'versionConflict'
  | 'forbidden'
  | 'notFound'
  | 'profileIncomplete'
  | 'unauthenticated'
  | 'invalid'
  | 'rateLimited'
  | 'network'
  | 'server';

export function classifyVenueError(error: unknown): VenueSubmitError {
  if (!(error instanceof AccountApiError)) return 'server';
  if (error.status === 409 && error.code === 'version_conflict') return 'versionConflict';
  if (error.kind === 'profileIncomplete' || error.kind === 'ageRestricted') return 'profileIncomplete';
  if (error.status === 403) return 'forbidden';
  switch (error.kind) {
    case 'unauthenticated':
    case 'notFound':
    case 'invalid':
    case 'rateLimited':
    case 'network':
      return error.kind;
    default:
      return 'server';
  }
}
