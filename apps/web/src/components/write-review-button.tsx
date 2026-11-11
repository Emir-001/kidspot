'use client';

import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { ArrowRight, PencilLine, Sparkles } from 'lucide-react';
import { defaultLocale, getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';

/**
 * "Write a review" entry point. Accounts (Supabase auth) are not live yet, so
 * there is no form and nothing is submitted: the button discloses a short
 * "coming soon" note that points to the early-access waitlist instead.
 * `children` (the section heading) sits on the same row as the button.
 */
export function WriteReviewButton({ locale = defaultLocale, children }: { locale?: Locale; children: ReactNode }) {
  const t = getDictionary(locale).venue;
  const panelId = useId();
  const [open, setOpen] = useState(false);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {children}
        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <PencilLine className="h-4 w-4" aria-hidden="true" />
          {t.writeReview}
        </button>
      </div>
      <div
        id={panelId}
        hidden={!open}
        className="mt-4 rounded-2xl border border-primary/30 bg-primary-soft p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 [&[hidden]]:hidden"
      >
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            {t.writeReviewSoonTitle}
          </p>
          <p className="mt-1 text-sm">{t.writeReviewSoonBody}</p>
        </div>
        <Link
          href={routes(locale).earlyAccessSection}
          className="btn btn-primary mt-3 w-full shrink-0 sm:mt-0 sm:w-auto"
        >
          {t.writeReviewCta}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
