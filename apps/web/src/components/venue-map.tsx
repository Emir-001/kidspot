'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { MapPinOff } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';

/** OpenFreeMap vector tiles (OpenStreetMap data) — free, no API key. */
const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const TURKEY_CENTER: [number, number] = [32.85, 39.0];

export interface MapVenue {
  id: string;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  /** Detail page URL in the current locale. */
  href: string;
  subtitle?: string;
}

interface VenueMapProps {
  venues: MapVenue[];
  locale?: Locale;
  className?: string;
  /** Require two fingers / Ctrl+scroll to move the map (for maps inside a scrolling page). */
  cooperativeGestures?: boolean;
  /** Zoom used when a single venue is shown. */
  singleZoom?: number;
}

type Status = 'loading' | 'ready' | 'error';

/**
 * Supplementary map. Every venue on it is also available as a list/link,
 * so the map is never the only way to reach content. Markers are real
 * <button>s with accessible names; popups contain a normal link.
 */
export function VenueMap({
  venues,
  locale,
  className = 'h-80',
  cooperativeGestures = false,
  singleZoom = 14,
}: VenueMapProps) {
  const t = getDictionary(locale).map;
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const libRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [status, setStatus] = useState<Status>('loading');

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    import('maplibre-gl')
      .then((lib) => {
        const container = containerRef.current;
        if (cancelled || !container) return;
        libRef.current = lib;
        let map: MapLibreMap;
        try {
          map = new lib.Map({
            container,
            style: MAP_STYLE_URL,
            center: TURKEY_CENTER,
            zoom: 5,
            attributionControl: { compact: true },
            cooperativeGestures,
            dragRotate: false,
            pitchWithRotate: false,
          });
        } catch {
          // WebGL unavailable or blocked.
          setStatus('error');
          return;
        }
        map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
        map.on('load', () => !cancelled && setStatus('ready'));
        map.on('error', () => {
          if (!cancelled && !map.isStyleLoaded()) setStatus('error');
        });
        mapRef.current = map;
        resizeObserver = new ResizeObserver(() => map.resize());
        resizeObserver.observe(container);
      })
      .catch(() => !cancelled && setStatus('error'));

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [cooperativeGestures]);

  // Sync markers and viewport with the venue list.
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (status !== 'ready' || !map || !lib) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = venues.map((venue) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ks-marker';
      button.setAttribute('aria-label', venue.name);
      button.appendChild(document.createElement('span'));

      const content = document.createElement('div');
      const title = document.createElement('p');
      title.className = 'ks-popup-title';
      title.textContent = venue.name;
      content.appendChild(title);
      if (venue.subtitle) {
        const sub = document.createElement('p');
        sub.className = 'ks-popup-sub';
        sub.textContent = venue.subtitle;
        content.appendChild(sub);
      }
      const link = document.createElement('a');
      const href = venue.href;
      link.href = href;
      link.textContent = t.viewDetails;
      link.className = 'ks-popup-link';
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        router.push(href);
      });
      content.appendChild(link);

      const popup = new lib.Popup({ offset: 22, maxWidth: '260px', focusAfterOpen: true }).setDOMContent(content);
      popup.on('open', () => button.setAttribute('aria-pressed', 'true'));
      popup.on('close', () => button.setAttribute('aria-pressed', 'false'));
      button.setAttribute('aria-pressed', 'false');

      return new lib.Marker({ element: button, anchor: 'bottom' })
        .setLngLat([venue.lng, venue.lat])
        .setPopup(popup)
        .addTo(map);
    });

    if (venues.length === 1) {
      map.jumpTo({ center: [venues[0].lng, venues[0].lat], zoom: singleZoom });
    } else if (venues.length > 1) {
      const bounds = new lib.LngLatBounds();
      venues.forEach((v) => bounds.extend([v.lng, v.lat]));
      map.fitBounds(bounds, { padding: 56, maxZoom: 14, duration: 0 });
    }
  }, [venues, status, router, singleZoom, t.viewDetails]);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-line bg-surface-muted ${className}`}>
      {/* MapLibre adds `.maplibregl-map { position: relative }` to this node, so size it with h-full/w-full. */}
      <div ref={containerRef} className="h-full w-full" role="region" aria-label={t.label} />
      {status === 'loading' && (
        <div className="absolute inset-0 grid place-items-center">
          <p className="rounded-full bg-surface px-4 py-2 text-sm text-ink-muted shadow-sm" role="status">
            {t.loading}
          </p>
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center" role="alert">
          <div className="max-w-xs">
            <MapPinOff className="mx-auto h-8 w-8 text-ink-muted" aria-hidden="true" />
            <p className="mt-3 text-sm text-ink-muted">{t.error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
