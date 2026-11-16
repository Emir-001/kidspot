import type { ReactNode, RefObject } from 'react';
import { CircleAlert, CircleCheck, Info } from 'lucide-react';

/** Inline error under a field; referenced by the field's `aria-describedby`. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

const TONES = {
  error: { role: 'alert', icon: CircleAlert, className: 'border-danger/40 bg-danger-soft text-danger' },
  success: { role: 'status', icon: CircleCheck, className: 'border-success/40 bg-success-soft text-ink' },
  info: { role: 'status', icon: Info, className: 'border-primary/30 bg-primary-soft text-ink' },
} as const;

/** Form-level message. Focusable so it can receive focus after submit. */
export function Notice({
  tone,
  title,
  children,
  focusRef,
  className = '',
}: {
  tone: keyof typeof TONES;
  title?: ReactNode;
  children?: ReactNode;
  focusRef?: RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  const { role, icon: Icon, className: toneClass } = TONES[tone];
  return (
    <div
      ref={focusRef}
      tabIndex={focusRef ? -1 : undefined}
      role={role}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${toneClass} ${className}`}
    >
      <Icon
        className={`mt-0.5 h-5 w-5 shrink-0 ${tone === 'success' ? 'text-success' : tone === 'info' ? 'text-primary' : ''}`}
        aria-hidden="true"
      />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      </div>
    </div>
  );
}

/** After a failed submit, move focus to the first invalid field (once React has rendered the errors). */
export function focusFirstInvalid(form: HTMLElement | null): void {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

/** Ids for a field's error + hint, joined for `aria-describedby`. */
export function describedBy(...ids: (string | false | null | undefined)[]): string | undefined {
  const value = ids.filter(Boolean).join(' ');
  return value || undefined;
}
