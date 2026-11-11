import { Info } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import type { DataSource } from '@/lib/types';

/** Shown whenever a page renders bundled sample data instead of API data. */
export function SampleDataNotice({ source, locale }: { source: DataSource; locale?: Locale }) {
  if (source !== 'fallback') return null;
  const t = getDictionary(locale);
  return (
    <p
      role="note"
      className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm text-accent-strong"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t.common.sampleDataNotice}</span>
    </p>
  );
}
