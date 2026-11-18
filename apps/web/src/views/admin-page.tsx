import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminConsole } from '@/components/admin/admin-console';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { pageMetadata } from '@/lib/seo';

/**
 * The console is never indexed. Its title is the neutral site name on purpose:
 * the server-rendered HTML of /yonetim must not reveal what lives there to
 * visitors who are not admins (they get a 404 once their role is known).
 */
export function adminMetadata(locale: Locale): Metadata {
  const t = getDictionary(locale);
  return pageMetadata({
    title: t.meta.siteName,
    absoluteTitle: true,
    description: t.meta.description,
    path: routes(locale).admin,
    locale,
    noindex: true,
  });
}

export function AdminPage({ locale }: { locale: Locale }) {
  return (
    <div className="container-page py-8 sm:py-12">
      <Suspense fallback={<div className="skeleton h-64" role="status" aria-label={getDictionary(locale).common.loading} />}>
        <AdminConsole locale={locale} />
      </Suspense>
    </div>
  );
}
