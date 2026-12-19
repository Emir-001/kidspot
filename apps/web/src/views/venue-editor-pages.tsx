import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AddVenueView } from '@/components/venues/add-venue-view';
import { EditVenueView } from '@/components/venues/edit-venue-view';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { pageMetadata } from '@/lib/seo';

/** Owner pages are personal: never indexed. */
export function addVenueMetadata(locale: Locale): Metadata {
  const t = getDictionary(locale);
  return pageMetadata({
    title: t.venueEditor.addTitle,
    description: t.venueEditor.addLead,
    path: routes(locale).addVenue,
    alternates: { tr: routes('tr').addVenue, en: routes('en').addVenue },
    locale,
    noindex: true,
  });
}

export function editVenueMetadata(locale: Locale, slug: string): Metadata {
  const t = getDictionary(locale);
  return pageMetadata({
    title: t.venueEditor.editTitle,
    description: t.meta.description,
    path: routes(locale).venueEdit(slug),
    alternates: { tr: routes('tr').venueEdit(slug), en: routes('en').venueEdit(slug) },
    locale,
    noindex: true,
  });
}

function EditorShell({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <div className="container-page max-w-3xl py-8 sm:py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      {lead && <p className="mt-2 text-ink-muted">{lead}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function AddVenuePage({ locale }: { locale: Locale }) {
  const v = getDictionary(locale).venueEditor;
  return (
    <EditorShell title={v.addTitle} lead={v.addLead}>
      <AddVenueView locale={locale} />
    </EditorShell>
  );
}

export function EditVenuePage({ locale, slug }: { locale: Locale; slug: string }) {
  return (
    <EditorShell title={getDictionary(locale).venueEditor.editTitle}>
      <EditVenueView locale={locale} slug={slug} />
    </EditorShell>
  );
}
