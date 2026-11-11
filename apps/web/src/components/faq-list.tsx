import { ChevronDown } from 'lucide-react';
import { faqJsonLd } from '@/lib/seo';
import { JsonLd } from './json-ld';

export interface Faq {
  question: string;
  answer: string;
}

/** Native <details> accordion (keyboard + screen reader support for free) + FAQPage JSON-LD. */
export function FaqList({ faqs, title, id = 'sss' }: { faqs: Faq[]; title: string; id?: string }) {
  if (faqs.length === 0) return null;
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-2xl font-bold">
        {title}
      </h2>
      <div className="mt-5 divide-y divide-line rounded-2xl border border-line bg-surface">
        {faqs.map((faq) => (
          <details key={faq.question} className="group px-5">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              <h3 className="text-base">{faq.question}</h3>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <p className="pb-5 text-ink-muted">{faq.answer}</p>
          </details>
        ))}
      </div>
      <JsonLd data={faqJsonLd(faqs)} />
    </section>
  );
}
