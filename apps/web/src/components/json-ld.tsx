import { serializeJsonLd, type JsonLd as JsonLdData } from '@/lib/seo';

export function JsonLd({ data }: { data: JsonLdData | JsonLdData[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
