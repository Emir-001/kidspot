import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';

export function NotFoundView({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const r = routes(locale);
  return (
    <div className="container-page flex flex-col items-center py-24 text-center">
      <SearchX className="h-12 w-12 text-ink-muted" aria-hidden="true" />
      <h1 className="mt-6 text-3xl font-bold">{t.errors.notFoundTitle}</h1>
      <p className="mt-3 max-w-md text-ink-muted">{t.errors.notFoundBody}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={r.explore} className="btn btn-primary">
          {t.errors.goExplore}
        </Link>
        <Link href={r.home} className="btn btn-secondary">
          {t.errors.backHome}
        </Link>
      </div>
    </div>
  );
}
