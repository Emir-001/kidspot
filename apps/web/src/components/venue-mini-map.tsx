'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import type { Locale } from '@/i18n';
import type { MapVenue } from './venue-map';

const VenueMap = dynamic(() => import('./venue-map').then((m) => m.VenueMap), {
  ssr: false,
  loading: () => <div className="skeleton h-64 w-full rounded-2xl" />,
});

/** Single-venue map for detail pages; cooperative gestures keep page scrolling smooth. */
export function VenueMiniMap({ venue, locale }: { venue: MapVenue; locale?: Locale }) {
  const venues = useMemo(() => [venue], [venue]);
  return <VenueMap venues={venues} locale={locale} className="h-64" cooperativeGestures singleZoom={15} />;
}
