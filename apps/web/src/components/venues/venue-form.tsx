'use client';

import Link from 'next/link';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { LoaderCircle, Lock } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { PRICE_RANGES, VENUE_TYPES } from '@/lib/venue-meta';
import {
  AMENITY_KEYS,
  firstInvalidField,
  validateVenue,
  VENUE_LIMITS,
  type VenueErrors,
  type VenueField,
  type VenueFormValues,
} from '@/lib/venue-form';
import { describedBy, FieldError, Notice } from '../form-bits';
import { VenueTypeIcon } from '../venue-type-icon';
import { LocationPicker } from './location-picker';

const AGES = Array.from({ length: VENUE_LIMITS.ageMax - VENUE_LIMITS.ageMin + 1 }, (_, i) => VENUE_LIMITS.ageMin + i);

interface VenueFormProps {
  locale: Locale;
  mode: 'create' | 'edit';
  initial: VenueFormValues;
  /** A request is in flight (or navigation after success is pending). */
  busy: boolean;
  /** Form-level message from the page (API error, "no changes", "reloaded"). */
  message?: ReactNode;
  cancelHref: string;
  onSubmit: (values: VenueFormValues) => void;
}

/**
 * Add / edit venue form. Validates on submit (mirroring the API DTO), then
 * re-validates as the user fixes fields; focus moves to the first invalid one.
 */
export function VenueForm({ locale, mode, initial, busy, message, cancelHref, onSubmit }: VenueFormProps) {
  const t = getDictionary(locale);
  const v = t.venueEditor;
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<VenueFormValues>(initial);
  const [errors, setErrors] = useState<VenueErrors>({});
  const [attempted, setAttempted] = useState(false);
  const editing = mode === 'edit';

  const validate = (next: VenueFormValues) => validateVenue(next, { requireLocation: !editing });

  const update = (patch: Partial<VenueFormValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    if (attempted) setErrors(validate(next));
  };

  const focusField = (field: VenueField) => {
    requestAnimationFrame(() => {
      const form = formRef.current;
      if (!form) return;
      const target =
        field === 'venueType'
          ? (form.querySelector<HTMLElement>(`input[name="${fid('type')}"]:checked`) ??
            form.querySelector<HTMLElement>(`input[name="${fid('type')}"]`))
          : document.getElementById(fid(field));
      target?.focus();
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    const found = validate(values);
    setErrors(found);
    const first = firstInvalidField(found);
    if (first) return focusField(first);
    onSubmit(values);
  };

  const errorCount = Object.keys(errors).length;
  const err = (field: VenueField) => errors[field];
  const errId = (field: VenueField) => (errors[field] ? fid(`${field}-error`) : false);
  const fieldError = (field: VenueField) => {
    const code = errors[field];
    return code ? <FieldError id={fid(`${field}-error`)}>{v.errors[code]}</FieldError> : null;
  };

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="space-y-6" aria-busy={busy || undefined}>
      {attempted && errorCount > 0 && <Notice tone="error">{v.errorSummary(errorCount)}</Notice>}
      {message}

      {/* Basics ----------------------------------------------------------- */}
      <section aria-labelledby={fid('basics')} className="card space-y-5 p-4 sm:p-6">
        <h2 id={fid('basics')} className="text-lg font-semibold">
          {v.sectionBasics}
        </h2>

        <div>
          <label htmlFor={fid('name')} className="field-label">
            {v.name}
          </label>
          <input
            id={fid('name')}
            className="input"
            value={values.name}
            onChange={(e) => update({ name: e.target.value })}
            maxLength={VENUE_LIMITS.nameMax}
            autoComplete="organization"
            required
            aria-invalid={err('name') ? true : undefined}
            aria-describedby={describedBy(errId('name'), fid('name-hint'))}
          />
          <p id={fid('name-hint')} className="mt-1.5 text-sm text-ink-muted">
            {v.nameHint}
          </p>
          {fieldError('name')}
        </div>

        <fieldset aria-describedby={describedBy(errId('venueType'))}>
          <legend className="field-label">{v.venueType}</legend>
          <div className="flex flex-wrap gap-2">
            {VENUE_TYPES.map((type) => (
              <label key={type} className="choice-chip gap-2">
                <input
                  type="radio"
                  name={fid('type')}
                  value={type}
                  className="sr-only"
                  checked={values.venueType === type}
                  onChange={() => update({ venueType: type })}
                />
                <VenueTypeIcon type={type} />
                {t.venueTypes[type]}
              </label>
            ))}
          </div>
          {fieldError('venueType')}
        </fieldset>

        <div>
          <label htmlFor={fid('description')} className="field-label">
            {v.description}
          </label>
          <textarea
            id={fid('description')}
            className="input min-h-28 resize-y py-2.5"
            value={values.description}
            onChange={(e) => update({ description: e.target.value })}
            maxLength={VENUE_LIMITS.descriptionMax}
            aria-invalid={err('description') ? true : undefined}
            aria-describedby={describedBy(errId('description'), fid('description-hint'))}
          />
          <p id={fid('description-hint')} className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm text-ink-muted">
            <span>{v.descriptionHint}</span>
            <span className="tabular-nums">{v.charCount(values.description.trim().length, VENUE_LIMITS.descriptionMax)}</span>
          </p>
          {fieldError('description')}
        </div>

        <fieldset>
          <legend className="field-label">{v.ages}</legend>
          <div className="grid grid-cols-2 gap-3">
            {(['ageMin', 'ageMax'] as const).map((key) => (
              <div key={key}>
                <label htmlFor={fid(key)} className="mb-1 block text-sm text-ink-muted">
                  {v[key]}
                </label>
                <select
                  id={fid(key)}
                  className="input"
                  value={values[key]}
                  onChange={(e) => update({ [key]: Number(e.target.value) })}
                  aria-invalid={err(key) ? true : undefined}
                  aria-describedby={describedBy(errId(key))}
                >
                  {AGES.map((age) => (
                    <option key={age} value={age}>
                      {v.ageOption(age)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          {fieldError('ageMin')}
          {fieldError('ageMax')}
        </fieldset>
      </section>

      {/* Location --------------------------------------------------------- */}
      <section aria-labelledby={fid('where')} className="card space-y-5 p-4 sm:p-6">
        <h2 id={fid('where')} className="text-lg font-semibold">
          {v.sectionLocation}
        </h2>

        <div
          id={fid('location')}
          role="group"
          tabIndex={-1}
          aria-labelledby={fid('location-label')}
          aria-describedby={describedBy(errId('location'), fid('location-hint'))}
          className="rounded-2xl focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus)]"
        >
          <p id={fid('location-label')} className="field-label">
            {v.location}
          </p>
          {editing ? (
            <p id={fid('location-hint')} className="mb-3 flex items-start gap-2 text-sm text-ink-muted">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {v.locationLocked}
            </p>
          ) : (
            <div id={fid('location-hint')} className="mb-3 space-y-1 text-sm text-ink-muted">
              <p>{v.locationHint}</p>
              <p className="hidden md:block">{v.locationKeyboardHint}</p>
            </div>
          )}
          <LocationPicker
            locale={locale}
            lat={values.lat}
            lng={values.lng}
            onChange={editing ? undefined : (lat, lng) => update({ lat, lng })}
            invalid={Boolean(err('location'))}
          />
          {fieldError('location')}
        </div>

        <div>
          <label htmlFor={fid('address')} className="field-label">
            {v.address}
          </label>
          <textarea
            id={fid('address')}
            className="input min-h-20 resize-y py-2.5"
            rows={2}
            value={values.address}
            onChange={(e) => update({ address: e.target.value })}
            maxLength={VENUE_LIMITS.addressMax}
            autoComplete="street-address"
            required
            aria-invalid={err('address') ? true : undefined}
            aria-describedby={describedBy(errId('address'), fid('address-hint'))}
          />
          <p id={fid('address-hint')} className="mt-1.5 text-sm text-ink-muted">
            {v.addressHint}
          </p>
          {fieldError('address')}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
          <div>
            <label htmlFor={fid('city')} className="field-label">
              {v.city}
            </label>
            <input
              id={fid('city')}
              className="input"
              value={values.city}
              onChange={(e) => update({ city: e.target.value })}
              maxLength={VENUE_LIMITS.cityMax}
              autoComplete="address-level2"
              required
              aria-invalid={err('city') ? true : undefined}
              aria-describedby={describedBy(errId('city'))}
            />
          </div>
          <div>
            <label htmlFor={fid('country')} className="field-label">
              {v.country}
            </label>
            <input
              id={fid('country')}
              className="input uppercase"
              value={values.country}
              onChange={(e) => update({ country: e.target.value.toUpperCase() })}
              maxLength={2}
              autoCapitalize="characters"
              autoComplete="country"
              spellCheck={false}
              required
              aria-invalid={err('country') ? true : undefined}
              aria-describedby={describedBy(errId('country'), fid('country-hint'))}
            />
          </div>
        </div>
        <p id={fid('country-hint')} className="-mt-3 text-sm text-ink-muted">
          {v.countryHint}
        </p>
        {fieldError('city')}
        {fieldError('country')}
      </section>

      {/* Contact ---------------------------------------------------------- */}
      <section aria-labelledby={fid('contact')} className="card space-y-5 p-4 sm:p-6">
        <h2 id={fid('contact')} className="text-lg font-semibold">
          {v.sectionContact}
        </h2>
        <div>
          <label htmlFor={fid('phone')} className="field-label">
            {v.phone}
          </label>
          <input
            id={fid('phone')}
            type="tel"
            inputMode="tel"
            className="input"
            value={values.phone}
            onChange={(e) => update({ phone: e.target.value })}
            maxLength={VENUE_LIMITS.phoneMax}
            autoComplete="tel"
            aria-invalid={err('phone') ? true : undefined}
            aria-describedby={describedBy(errId('phone'))}
          />
          {fieldError('phone')}
        </div>
        <div>
          <label htmlFor={fid('website')} className="field-label">
            {v.website}
          </label>
          <input
            id={fid('website')}
            type="url"
            inputMode="url"
            className="input"
            value={values.website}
            onChange={(e) => update({ website: e.target.value })}
            maxLength={VENUE_LIMITS.websiteMax}
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={err('website') ? true : undefined}
            aria-describedby={describedBy(errId('website'), fid('website-hint'))}
          />
          <p id={fid('website-hint')} className="mt-1.5 text-sm text-ink-muted">
            {v.websiteHint}
          </p>
          {fieldError('website')}
        </div>
      </section>

      {/* Price & amenities ----------------------------------------------- */}
      <section aria-labelledby={fid('details')} className="card space-y-5 p-4 sm:p-6">
        <h2 id={fid('details')} className="text-lg font-semibold">
          {v.sectionDetails}
        </h2>
        <fieldset>
          <legend className="field-label">{v.priceRange}</legend>
          <div className="flex flex-wrap gap-2">
            {PRICE_RANGES.map((price) => (
              <label key={price} className="choice-chip">
                <input
                  type="radio"
                  name={fid('price')}
                  value={price}
                  className="sr-only"
                  checked={values.priceRange === price}
                  onChange={() => update({ priceRange: price })}
                />
                {t.priceRanges[price]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="field-label">{v.amenities}</legend>
          <div className="flex flex-wrap gap-2">
            {AMENITY_KEYS.map((key) => (
              <label key={key} className="choice-chip">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={values.amenities[key]}
                  onChange={(e) => update({ amenities: { ...values.amenities, [key]: e.target.checked } })}
                />
                {v.amenityLabels[key]}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      {/* Actions: pinned above the bottom tab bar on phones. ---------------- */}
      <div className="sticky bottom-[var(--bottom-nav-h)] z-10 -mx-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 md:static md:mx-0 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
        <div className="flex gap-2 sm:justify-end">
          <Link href={cancelHref} className="btn btn-ghost">
            {v.cancel}
          </Link>
          <button type="submit" className="btn btn-primary flex-1 sm:min-w-44 sm:flex-none" disabled={busy}>
            {busy && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
            {busy ? (editing ? v.saving : v.sending) : editing ? v.submitEdit : v.submitCreate}
          </button>
        </div>
      </div>
    </form>
  );
}
