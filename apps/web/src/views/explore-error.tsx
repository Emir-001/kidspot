'use client';

import { CloudOff } from 'lucide-react';
import { useEffect } from 'react';
import { getDictionary, type Locale } from '@/i18n';
import { reportError } from '@/lib/report-error';

interface ExploreErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  locale: Locale;
}

export function ExploreError({ error, reset, locale }: ExploreErrorProps) {
  const t = getDictionary(locale);

  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  return (
    <div className="container-page py-16">
      <div role="alert" className="card mx-auto flex max-w-lg flex-col items-center px-6 py-12 text-center">
        <CloudOff className="h-10 w-10 text-ink-muted" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold">{t.explore.errorTitle}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t.explore.errorBody}</p>
        <button type="button" className="btn btn-primary mt-6" onClick={reset}>
          {t.common.retry}
        </button>
      </div>
    </div>
  );
}
