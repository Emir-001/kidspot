import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Faceted filter combinations are crawl traps; city/type landing pages cover them.
        disallow: [
          '/kesfet?',
          '/en/explore?',
          '/yonetim',
          '/en/admin',
          '/sifremi-unuttum',
          '/sifre-yenile',
          '/en/forgot-password',
          '/en/reset-password',
        ],
      },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
