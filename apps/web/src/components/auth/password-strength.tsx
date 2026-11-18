import { getDictionary, type Locale } from '@/i18n';
import type { PasswordStrength as Strength } from '@/lib/auth/signup';

const STRENGTH_BARS = { weak: 1, medium: 2, strong: 3 } as const;

/** Three-bar strength hint (a hint, not a rule) shared by sign-up and password reset. */
export function PasswordStrengthMeter({ id, locale, strength }: { id: string; locale: Locale; strength: Strength }) {
  const t = getDictionary(locale).auth;
  return (
    <div id={id} className="mt-2 flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={`h-1.5 flex-1 rounded-full ${
              bar <= STRENGTH_BARS[strength]
                ? strength === 'strong'
                  ? 'bg-success'
                  : strength === 'medium'
                    ? 'bg-star'
                    : 'bg-danger'
                : 'bg-surface-muted'
            }`}
          />
        ))}
      </div>
      <span className="text-sm font-medium">
        {t.strengthLabel}: {t.strength[strength]}
      </span>
    </div>
  );
}
