import { Star } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { formatRating } from '@/lib/format';

/** Five stars (decorative) + a numeric value. Screen readers get one sentence. */
export function Stars({ value, size = 'h-4 w-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-star" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className="relative inline-block">
            <Star className={`${size} text-line-strong/50`} strokeWidth={1.75} />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className={`${size} fill-current`} strokeWidth={1.75} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function RatingSummary({
  rating,
  count,
  locale,
  size = 'sm',
}: {
  rating: number | null;
  count: number;
  locale?: Locale;
  size?: 'sm' | 'lg';
}) {
  const t = getDictionary(locale).venue;
  if (rating === null || count === 0) {
    return <span className="text-sm text-ink-muted">{t.noReviewsYet}</span>;
  }
  const formatted = formatRating(rating, locale);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <Stars value={rating} size={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />
      <span className={size === 'lg' ? 'text-lg font-semibold' : 'text-sm font-semibold'} aria-hidden="true">
        {formatted}
      </span>
      <span className="sr-only">{t.ratingOutOf(formatted)},</span>
      <span className="text-sm text-ink-muted">({t.reviewCount(count)})</span>
    </span>
  );
}
