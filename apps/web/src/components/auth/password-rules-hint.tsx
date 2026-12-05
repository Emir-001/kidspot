import { Check, Circle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { checkPasswordRules, PASSWORD_RULES } from '@/lib/auth/password-rules';

/**
 * Live checklist of the server's password policy, shown under a new-password
 * field. It is the field's description (read on focus), not a live region, so
 * screen readers are not interrupted on every keystroke.
 */
export function PasswordRulesHint({ id, locale, password }: { id: string; locale: Locale; password: string }) {
  const t = getDictionary(locale).auth.passwordRules;
  const result = checkPasswordRules(password);
  return (
    <div id={id} className="mt-2">
      <p className="text-sm text-ink-muted">{t.title}:</p>
      <ul className="mt-1 grid grid-cols-1 gap-x-4 gap-y-0.5 text-sm min-[400px]:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const met = result[rule];
          return (
            <li
              key={rule}
              data-rule={rule}
              data-met={met}
              className={`flex items-center gap-1.5 ${met ? 'text-success' : 'text-ink-muted'}`}
            >
              {met ? (
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.5} />
              ) : (
                <Circle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {t[rule]}
                <span className="sr-only">: {met ? t.met : t.unmet}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
