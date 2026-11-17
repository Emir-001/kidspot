import { TriangleAlert } from 'lucide-react';
import { defaultLocale, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { Breadcrumbs } from './breadcrumbs';

const COPY = {
  tr: {
    home: 'Ana sayfa',
    toc: 'İçindekiler',
    updated: 'Son güncelleme',
    draftTitle: 'Taslak metin.',
    draftBody:
      'Bu belge yayına alınmadan önce hukuki danışman tarafından gözden geçirilmelidir. Köşeli parantez içindeki alanlar (ör. [Şirket Unvanı]) doldurulmalıdır.',
  },
  en: {
    home: 'Home',
    toc: 'Contents',
    updated: 'Last updated',
    draftTitle: 'Draft text.',
    draftBody:
      'This document must be reviewed by legal counsel before it is published. Fields in square brackets (e.g. [Company Name]) must be filled in.',
  },
} as const;

interface LegalPageProps {
  locale?: Locale;
  title: string;
  path: string;
  updated: string;
  sections: { id: string; title: string }[];
  children: React.ReactNode;
}

/** Shared shell for legal documents: draft warning, table of contents, readable measure. */
export function LegalPage({ locale = defaultLocale, title, path, updated, sections, children }: LegalPageProps) {
  const c = COPY[locale];
  return (
    <div className="container-page py-8 sm:py-10">
      <Breadcrumbs
        locale={locale}
        items={[
          { name: c.home, path: routes(locale).home },
          { name: title, path },
        ]}
      />
      <div className="mt-6 grid gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav aria-labelledby="toc-title" className="card p-4">
            <h2 id="toc-title" className="text-sm font-semibold">
              {c.toc}
            </h2>
            <ol className="mt-2 space-y-1 text-sm">
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="block rounded py-1 text-ink-muted hover:text-ink hover:underline">
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
        <article className="max-w-3xl">
          <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-ink-muted">{c.updated}: {updated}</p>
          <div
            role="note"
            className="mt-6 flex items-start gap-3 rounded-xl border border-accent/40 bg-accent-soft p-4 text-sm text-accent-strong"
          >
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p>
              <strong>{c.draftTitle}</strong> {c.draftBody}
            </p>
          </div>
          <div className="prose-legal mt-8">{children}</div>
        </article>
      </div>
    </div>
  );
}
