import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { breadcrumbJsonLd } from '@/lib/seo';
import { JsonLd } from './json-ld';

export interface Crumb {
  name: string;
  path: string;
}

/** Visible breadcrumb trail + BreadcrumbList JSON-LD. The last item is the current page. */
export function Breadcrumbs({ items, locale }: { items: Crumb[]; locale?: Locale }) {
  const t = getDictionary(locale);
  return (
    <>
      <nav aria-label={t.common.breadcrumb} className="text-sm text-ink-muted">
        <ol className="flex flex-wrap items-center gap-x-1 gap-y-1">
          {items.map((item, index) => {
            const last = index === items.length - 1;
            return (
              <li key={item.path} className="inline-flex items-center gap-1">
                {last ? (
                  <span aria-current="page" className="font-medium text-ink">
                    {item.name}
                  </span>
                ) : (
                  <>
                    <Link href={item.path} className="rounded py-1 underline-offset-4 hover:text-ink hover:underline">
                      {item.name}
                    </Link>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(items)} />
    </>
  );
}
