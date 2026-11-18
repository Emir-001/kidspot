'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { CircleAlert } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { reportError } from '@/lib/report-error';

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  locale: Locale;
}

export function RouteError({ error, reset, locale }: RouteErrorProps) {
  const t = getDictionary(locale);

  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  return (
    <div role="alert" className="container-page flex flex-col items-center py-24 text-center">
      <CircleAlert className="h-12 w-12 text-danger" aria-hidden="true" />
      <h1 className="mt-6 text-3xl font-bold">{t.errors.genericTitle}</h1>
      <p className="mt-3 max-w-md text-ink-muted">{t.errors.genericBody}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-primary" onClick={reset}>
          {t.common.retry}
        </button>
        <Link href={routes(locale).home} className="btn btn-secondary">
          {t.errors.backHome}
        </Link>
      </div>
    </div>
  );
}
