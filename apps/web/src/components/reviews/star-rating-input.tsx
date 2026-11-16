'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';

interface StarRatingInputProps {
  name: string;
  legend: string;
  value: number;
  onChange: (value: number) => void;
  locale: Locale;
  required?: boolean;
  /** Show a "clear" button once a value is set (optional ratings). */
  clearable?: boolean;
  errorId?: string;
  invalid?: boolean;
  size?: 'lg' | 'md';
}

/**
 * 1–5 star picker built on native radio inputs: Tab enters the group, arrow
 * keys change the value, each star has a spoken name ("4 stars – Good").
 */
export function StarRatingInput({
  name,
  legend,
  value,
  onChange,
  locale,
  required = false,
  clearable = false,
  errorId,
  invalid = false,
  size = 'md',
}: StarRatingInputProps) {
  const t = getDictionary(locale).reviewForm;
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const icon = size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';

  return (
    <fieldset aria-describedby={errorId} aria-invalid={invalid || undefined}>
      <legend className={size === 'lg' ? 'field-label' : 'text-sm font-medium'}>{legend}</legend>
      <div className="mt-1 flex flex-wrap items-center gap-x-2">
        <div className="-ml-2 flex" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="ks-star" onMouseEnter={() => setHover(n)}>
              <input
                type="radio"
                name={name}
                value={n}
                className="sr-only"
                checked={value === n}
                required={required && n === 1}
                aria-invalid={invalid && n === 1 ? true : undefined}
                onChange={() => onChange(n)}
              />
              <Star
                className={`${icon} ${n <= shown ? 'fill-current' : 'text-line-strong'}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="sr-only">
                {t.stars(n)} – {t.starLabels[n - 1]}
              </span>
            </label>
          ))}
        </div>
        <span className="min-w-[5.5rem] text-sm font-medium text-ink-muted" aria-hidden="true">
          {shown ? t.starLabels[shown - 1] : ''}
        </span>
        {clearable && value > 0 && (
          <button
            type="button"
            className="btn btn-ghost px-2 text-sm"
            onClick={() => onChange(0)}
            aria-label={t.clearRating(legend)}
          >
            {t.clear}
          </button>
        )}
      </div>
    </fieldset>
  );
}
