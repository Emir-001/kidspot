'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { Crosshair, LoaderCircle, LocateFixed, MapPinOff } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { formatCoordinate } from '@/lib/venue-form';

/** Same free OpenFreeMap style as the explore map. */
const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const TURKEY_CENTER: [number, number] = [32.85, 39.0];
const PICKED_ZOOM = 16;

interface LocationPickerProps {
  locale: Locale;
  lat: number | null;
  lng: number | null;
  /** Omit for a read-only map (edit mode: the location is fixed). */
  onChange?: (lat: number, lng: number) => void;
  /** Ids for the group's `aria-describedby` (error, hints). */
  describedBy?: string;
  invalid?: boolean;
}

const hasPoint = (lat: number | null, lng: number | null): lat is number =>
  lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);

/**
 * Tap/click the map to drop a pin, drag the pin to fine-tune. Keyboard users
 * pan with the arrow keys (MapLibre's keyboard handler) and press
 * "Use map center". Cooperative gestures keep one-finger page scrolling on phones.
 */
export function LocationPicker({ locale, lat, lng, onChange, describedBy, invalid = false }: LocationPickerProps) {
  const v = getDictionary(locale).venueEditor;
  const m = getDictionary(locale).map;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const libRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const initialRef = useRef({ lat, lng });
  const [mapStatus, setMapStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [geo, setGeo] = useState<'idle' | 'busy' | 'error'>('idle');
  const readOnly = !onChange;

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    import('maplibre-gl')
      .then((lib) => {
        const container = containerRef.current;
        if (cancelled || !container) return;
        libRef.current = lib;
        const start = initialRef.current;
        const picked = hasPoint(start.lat, start.lng);
        let map: MapLibreMap;
        try {
          map = new lib.Map({
            container,
            style: MAP_STYLE_URL,
            center: picked ? [start.lng as number, start.lat as number] : TURKEY_CENTER,
            zoom: picked ? PICKED_ZOOM - 1 : 5,
            attributionControl: { compact: true },
            cooperativeGestures: true,
            dragRotate: false,
            pitchWithRotate: false,
          });
        } catch {
          setMapStatus('error');
          return;
        }
        map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
        map.on('load', () => !cancelled && setMapStatus('ready'));
        map.on('error', () => {
          if (!cancelled && !map.isStyleLoaded()) setMapStatus('error');
        });
        map.on('click', (event) => {
          onChangeRef.current?.(round(event.lngLat.lat), round(event.lngLat.lng));
        });
        mapRef.current = map;
        resizeObserver = new ResizeObserver(() => map.resize());
        resizeObserver.observe(container);
      })
      .catch(() => !cancelled && setMapStatus('error'));

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Keep the pin in sync with the value.
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (mapStatus !== 'ready' || !map || !lib) return;
    if (!hasPoint(lat, lng)) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      // Decorative: the coordinates below are the accessible value.
      const element = document.createElement('div');
      element.className = 'ks-marker';
      element.setAttribute('aria-hidden', 'true');
      element.appendChild(document.createElement('span'));
      const marker = new lib.Marker({ element, anchor: 'bottom', draggable: !readOnly }).setLngLat([lng as number, lat]).addTo(map);
      marker.on('dragend', () => {
        const point = marker.getLngLat();
        onChangeRef.current?.(round(point.lat), round(point.lng));
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLngLat([lng as number, lat]);
    }
  }, [lat, lng, mapStatus, readOnly]);

  const pick = (nextLat: number, nextLng: number, fly: boolean) => {
    onChange?.(round(nextLat), round(nextLng));
    if (fly) {
      const map = mapRef.current;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      map?.[reduce ? 'jumpTo' : 'easeTo']({ center: [nextLng, nextLat], zoom: Math.max(map.getZoom(), PICKED_ZOOM) });
    }
  };

  const locateMe = () => {
    if (!('geolocation' in navigator)) return setGeo('error');
    setGeo('busy');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeo('idle');
        pick(position.coords.latitude, position.coords.longitude, true);
      },
      () => setGeo('error'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const pickMapCenter = () => {
    const center = mapRef.current?.getCenter();
    if (center) pick(center.lat, center.lng, false);
  };

  const picked = hasPoint(lat, lng);

  return (
    <div>
      <div
        className={`relative h-64 overflow-hidden rounded-2xl border bg-surface-muted sm:h-80 ${invalid ? 'border-2 border-danger' : 'border-line'}`}
      >
        <div ref={containerRef} className="h-full w-full" role="region" aria-label={v.location} aria-describedby={describedBy} />
        {!readOnly && mapStatus === 'ready' && (
          // Centre crosshair: shows what "Use map center" will pick.
          <Crosshair
            className="pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 text-ink/60"
            aria-hidden="true"
          />
        )}
        {mapStatus === 'loading' && (
          <div className="absolute inset-0 grid place-items-center">
            <p className="rounded-full bg-surface px-4 py-2 text-sm text-ink-muted shadow-sm" role="status">
              {m.loading}
            </p>
          </div>
        )}
        {mapStatus === 'error' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center" role="alert">
            <div className="max-w-xs">
              <MapPinOff className="mx-auto h-8 w-8 text-ink-muted" aria-hidden="true" />
              <p className="mt-3 text-sm text-ink-muted">{m.error}</p>
            </div>
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-secondary" onClick={locateMe} disabled={geo === 'busy'}>
            {geo === 'busy' ? (
              <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
            )}
            {geo === 'busy' ? v.locating : v.useMyLocation}
          </button>
          <button type="button" className="btn btn-secondary" onClick={pickMapCenter} disabled={mapStatus !== 'ready'}>
            <Crosshair className="h-4 w-4" aria-hidden="true" />
            {v.useMapCenter}
          </button>
        </div>
      )}
      {geo === 'error' && <p className="mt-2 text-sm text-danger">{v.locationError}</p>}

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm" aria-live="polite">
        <div className="rounded-xl bg-surface-muted px-3 py-2">
          <dt className="text-ink-muted">{v.latitude}</dt>
          <dd className="font-medium tabular-nums">{picked ? formatCoordinate(lat) : v.notPicked}</dd>
        </div>
        <div className="rounded-xl bg-surface-muted px-3 py-2">
          <dt className="text-ink-muted">{v.longitude}</dt>
          <dd className="font-medium tabular-nums">{picked ? formatCoordinate(lng as number) : v.notPicked}</dd>
        </div>
      </dl>
    </div>
  );
}

/** 6 decimals ≈ 10 cm: plenty for a venue, keeps payloads tidy. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
