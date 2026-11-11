import { ImageResponse } from 'next/og';
import type { Locale } from '@/i18n';

export const ogImageSize = { width: 1200, height: 630 };

const COPY: Record<Locale, { headline: string; tagline: string }> = {
  tr: {
    headline: 'Çocuğunuzla gidebileceğiniz doğru yeri bulun.',
    tagline: 'Gerçek ebeveyn yorumları · Yaşa uygun filtreler · Harita',
  },
  en: {
    headline: 'Find the right place to go with your child.',
    tagline: 'Real parent reviews · Age-based filters · Map',
  },
};

/**
 * Default social share image (1200×630). Rendered by `app/opengraph-image.tsx`
 * (Turkish) and `app/en/opengraph-image.tsx` (English). ImageResponse cannot
 * read CSS variables, so the light-theme token values are inlined here.
 */
export function renderOgImage(locale: Locale) {
  const copy = COPY[locale];
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px 80px',
        background: '#fbf8f3',
        color: '#1f2a30',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <svg width="72" height="72" viewBox="0 0 32 32">
          <path
            d="M16 2.5c-6.1 0-11 4.8-11 10.8 0 7.6 9.1 15.2 10.2 16.1a1.3 1.3 0 0 0 1.6 0C17.9 28.5 27 20.9 27 13.3 27 7.3 22.1 2.5 16 2.5Z"
            fill="#0f6b63"
          />
          <circle cx="16" cy="13" r="5.25" fill="#ffffff" />
        </svg>
        <div style={{ display: 'flex', fontSize: 52, fontWeight: 700 }}>
          <span>Kid</span>
          <span style={{ color: '#0f6b63' }}>Spot</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, maxWidth: 980 }}>{copy.headline}</div>
        <div style={{ fontSize: 32, color: '#55626b' }}>{copy.tagline}</div>
      </div>
      <div style={{ display: 'flex', height: 12, borderRadius: 6, background: '#c2410c', width: 160 }} />
    </div>,
    ogImageSize,
  );
}
