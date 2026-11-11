import type { ReactNode } from 'react';
import type { VenueType } from '@/lib/types';

/**
 * Flat, decorative scene per venue type, used instead of a photo while venues
 * have no approved photos. Built only from design tokens (CSS variables), so
 * it follows light/dark mode, and drawn on a 320×200 canvas with the subject
 * kept inside y≈50–160 so it survives `slice` cropping at 2:1, 16:10 and 21:9.
 *
 * Purely decorative: callers render the venue name/type as text nearby.
 */

type Family = 'teal' | 'warm' | 'neutral';

const FAMILY: Record<VenueType, Family> = {
  restaurant: 'warm',
  cafe: 'warm',
  indoor_play: 'warm',
  park: 'teal',
  playground: 'teal',
  aquapark: 'teal',
  zoo: 'teal',
  museum: 'neutral',
  library: 'neutral',
  other: 'neutral',
};

const BACKGROUND: Record<Family, string> = {
  teal: 'var(--primary-soft)',
  warm: 'var(--accent-soft)',
  neutral: 'var(--surface-muted)',
};

const P = 'var(--primary)';
const A = 'var(--accent)';
const S = 'var(--star)';
const SURFACE = 'var(--surface)';
/** Always-dark ink for tiny details (eyes), in both themes. */
const DARK = 'rgb(var(--shadow-color))';

function Backdrop({ family }: { family: Family }) {
  return (
    <>
      <rect width="320" height="200" fill={BACKGROUND[family]} />
      <circle cx="266" cy="50" r="24" fill={S} opacity="0.32" />
      <g fill={SURFACE} opacity="0.55">
        <rect x="26" y="72" width="46" height="12" rx="6" />
        <rect x="40" y="64" width="22" height="14" rx="7" />
      </g>
      <path d="M0 152 Q 70 132 150 146 T 320 140 V200 H0Z" fill={P} opacity="0.12" />
      <path d="M0 168 Q 90 150 190 162 T 320 160 V200 H0Z" fill={P} opacity="0.16" />
      <g fill={A} opacity="0.35">
        <circle cx="58" cy="104" r="3" />
        <circle cx="272" cy="112" r="2.5" />
        <circle cx="236" cy="78" r="2" />
      </g>
    </>
  );
}

const SCENES: Record<VenueType, ReactNode> = {
  restaurant: (
    <>
      <rect x="78" y="132" width="164" height="7" rx="3.5" fill={P} />
      <rect x="96" y="139" width="6" height="22" rx="3" fill={P} opacity="0.7" />
      <rect x="218" y="139" width="6" height="22" rx="3" fill={P} opacity="0.7" />
      <circle cx="160" cy="98" r="30" fill={SURFACE} />
      <circle cx="160" cy="98" r="21" fill="none" stroke={A} strokeOpacity="0.35" strokeWidth="2" />
      <path
        d="M150 92c4-9 18-9 22 0 6 2 6 12-2 13-4 6-16 6-20 0-7-1-7-11 0-13Z"
        fill={SURFACE}
        stroke={S}
        strokeOpacity="0.5"
      />
      <circle cx="161" cy="99" r="7" fill={S} />
      <g fill={P}>
        <rect x="112" y="70" width="3" height="16" rx="1.5" />
        <rect x="117.5" y="70" width="3" height="16" rx="1.5" />
        <rect x="123" y="70" width="3" height="16" rx="1.5" />
        <rect x="112" y="83" width="14" height="6" rx="3" />
        <rect x="116.5" y="86" width="5" height="40" rx="2.5" />
        <path d="M199 70c9 4 11 19 8 30h-8Z" />
        <rect x="199" y="98" width="6" height="28" rx="3" />
      </g>
    </>
  ),
  cafe: (
    <>
      <ellipse cx="156" cy="142" rx="48" ry="7" fill={P} opacity="0.3" />
      <path d="M186 102h6a12 12 0 0 1 0 24h-8" fill="none" stroke={P} strokeWidth="6" strokeLinecap="round" />
      <path d="M126 96h62v28a20 20 0 0 1-20 20h-22a20 20 0 0 1-20-20Z" fill={P} />
      <rect x="126" y="104" width="62" height="6" fill={SURFACE} opacity="0.25" />
      <g fill="none" stroke={A} strokeWidth="3.5" strokeLinecap="round" opacity="0.7">
        <path d="M144 86q-6-8 0-15t0-15" />
        <path d="M158 86q-6-8 0-15t0-15" />
        <path d="M172 86q-6-8 0-15t0-15" />
      </g>
      <circle cx="228" cy="134" r="14" fill={S} />
      <g fill={A} opacity="0.75">
        <circle cx="223" cy="130" r="2" />
        <circle cx="232" cy="136" r="2" />
        <circle cx="226" cy="140" r="1.6" />
        <circle cx="233" cy="128" r="1.6" />
      </g>
    </>
  ),
  park: (
    <>
      <rect x="117" y="104" width="9" height="50" rx="4" fill={A} opacity="0.75" />
      <circle cx="121" cy="92" r="28" fill={P} />
      <circle cx="111" cy="83" r="10" fill={SURFACE} opacity="0.18" />
      <rect x="204" y="118" width="7" height="36" rx="3.5" fill={A} opacity="0.75" />
      <circle cx="207" cy="106" r="20" fill={P} opacity="0.75" />
      <g fill={A}>
        <rect x="146" y="124" width="44" height="5" rx="2.5" />
        <rect x="146" y="134" width="44" height="5" rx="2.5" />
        <rect x="150" y="139" width="4" height="14" rx="2" />
        <rect x="182" y="139" width="4" height="14" rx="2" />
      </g>
      <g fill={S}>
        <circle cx="86" cy="150" r="3" />
        <circle cx="244" cy="150" r="3" />
        <circle cx="96" cy="154" r="2" />
      </g>
    </>
  ),
  playground: (
    <>
      <g fill={P}>
        <rect x="104" y="80" width="5" height="74" rx="2.5" />
        <rect x="128" y="80" width="5" height="74" rx="2.5" />
        <rect x="100" y="76" width="40" height="7" rx="3.5" />
      </g>
      <g fill={P} opacity="0.6">
        <rect x="109" y="96" width="19" height="4" rx="2" />
        <rect x="109" y="112" width="19" height="4" rx="2" />
        <rect x="109" y="128" width="19" height="4" rx="2" />
        <rect x="109" y="144" width="19" height="4" rx="2" />
      </g>
      <path d="M138 82c34 0 40 62 82 66" fill="none" stroke={A} strokeWidth="11" strokeLinecap="round" />
      <path
        d="M138 82c34 0 40 62 82 66"
        fill="none"
        stroke={SURFACE}
        strokeOpacity="0.3"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="244" cy="142" r="11" fill={S} />
      <path d="M233 142a11 11 0 0 0 22 0" fill="none" stroke={SURFACE} strokeOpacity="0.5" strokeWidth="2.5" />
    </>
  ),
  museum: (
    <>
      <path d="M106 86 160 56l54 30Z" fill={P} />
      <circle cx="160" cy="76" r="5" fill={S} />
      <rect x="104" y="86" width="112" height="8" rx="2" fill={P} />
      <g fill={P} opacity="0.55">
        <rect x="116" y="98" width="12" height="38" rx="2" />
        <rect x="140" y="98" width="12" height="38" rx="2" />
        <rect x="168" y="98" width="12" height="38" rx="2" />
        <rect x="192" y="98" width="12" height="38" rx="2" />
      </g>
      <rect x="102" y="136" width="116" height="7" rx="2" fill={P} />
      <rect x="94" y="143" width="132" height="7" rx="2" fill={P} opacity="0.8" />
    </>
  ),
  aquapark: (
    <>
      <rect x="94" y="64" width="10" height="90" rx="3" fill={A} />
      <rect x="88" y="60" width="24" height="7" rx="3.5" fill={A} />
      <path d="M108 66c56-6 22 52 74 54s40 22 52 30" fill="none" stroke={S} strokeWidth="12" strokeLinecap="round" />
      <path
        d="M108 66c56-6 22 52 74 54s40 22 52 30"
        fill="none"
        stroke={SURFACE}
        strokeOpacity="0.35"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M0 152c20-8 40 8 60 0s40 8 60 0 40 8 60 0 40 8 60 0 40 8 60 0 40 8 60 0V200H0Z"
        fill={P}
        opacity="0.35"
      />
      <path d="M0 166c20-8 40 8 60 0s40 8 60 0 40 8 60 0 40 8 60 0 40 8 60 0 40 8 60 0V200H0Z" fill={P} opacity="0.5" />
      <g fill={SURFACE} opacity="0.8">
        <circle cx="236" cy="140" r="4" />
        <circle cx="246" cy="134" r="3" />
        <circle cx="228" cy="134" r="2.5" />
      </g>
    </>
  ),
  indoor_play: (
    <>
      <rect x="116" y="112" width="38" height="38" rx="6" fill={P} />
      <circle cx="135" cy="131" r="9" fill={SURFACE} opacity="0.85" />
      <rect x="158" y="112" width="38" height="38" rx="6" fill={A} />
      <path d="M177 121l10 18h-20Z" fill={SURFACE} opacity="0.85" />
      <rect x="137" y="72" width="38" height="38" rx="6" fill={S} transform="rotate(-6 156 91)" />
      <rect x="148" y="83" width="16" height="16" rx="3" fill={SURFACE} opacity="0.85" transform="rotate(-6 156 91)" />
      <circle cx="228" cy="138" r="13" fill={P} opacity="0.65" />
      <path d="M215 138h26M228 125c-6 7-6 19 0 26" fill="none" stroke={SURFACE} strokeOpacity="0.7" strokeWidth="2.5" />
    </>
  ),
  zoo: (
    <>
      <circle cx="136" cy="78" r="13" fill={A} />
      <circle cx="184" cy="78" r="13" fill={A} />
      <circle cx="136" cy="78" r="6.5" fill={S} opacity="0.7" />
      <circle cx="184" cy="78" r="6.5" fill={S} opacity="0.7" />
      <circle cx="160" cy="106" r="35" fill={A} />
      <ellipse cx="160" cy="119" rx="16" ry="12" fill="var(--accent-soft)" />
      <ellipse cx="160" cy="113" rx="5.5" ry="4" fill={DARK} />
      <path d="M155 122q5 4 10 0" fill="none" stroke={DARK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="147" cy="99" r="3.5" fill={DARK} />
      <circle cx="173" cy="99" r="3.5" fill={DARK} />
      <g fill={P}>
        <path d="M92 156c0-16 4-26 10-30-2 12 0 22-4 30Z" />
        <path d="M100 156c2-12 8-18 14-20-4 8-6 14-6 20Z" opacity="0.7" />
        <path d="M228 156c0-14-3-24-9-28 2 10 0 20 3 28Z" />
        <path d="M222 156c-2-10-6-16-12-18 3 7 5 12 5 18Z" opacity="0.7" />
      </g>
    </>
  ),
  library: (
    <>
      <rect x="114" y="130" width="92" height="14" rx="3" fill={P} />
      <rect x="120" y="116" width="82" height="14" rx="3" fill={A} />
      <rect x="110" y="102" width="88" height="14" rx="3" fill={S} />
      <g fill={SURFACE} opacity="0.6">
        <rect x="196" y="134" width="6" height="6" rx="1" />
        <rect x="114" y="120" width="5" height="6" rx="1" />
        <rect x="190" y="106" width="5" height="6" rx="1" />
      </g>
      <path
        d="M156 98c-12-10-30-12-44-8V68c14-4 32-2 44 8Z"
        fill={SURFACE}
        stroke={P}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M164 98c12-10 30-12 44-8V68c-14-4-32-2-44 8Z"
        fill={SURFACE}
        stroke={P}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M156 76v22M164 76v22" stroke={P} strokeWidth="2" />
      <g stroke={P} strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round">
        <path d="M122 76c8-1 16 0 24 4M122 84c8-1 16 0 24 4" />
        <path d="M174 80c8-4 16-5 24-4M174 88c8-4 16-5 24-4" />
      </g>
    </>
  ),
  other: (
    <>
      <path
        d="M78 148c40-24 110 14 164-12"
        fill="none"
        stroke={A}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 10"
        opacity="0.7"
      />
      <path d="M160 54c-17 0-30 13-30 29 0 21 24 41 28 44a3 3 0 0 0 4 0c4-3 28-23 28-44 0-16-13-29-30-29Z" fill={P} />
      <circle cx="160" cy="83" r="11" fill={SURFACE} />
      <ellipse cx="160" cy="134" rx="16" ry="4" fill={P} opacity="0.25" />
      <circle cx="78" cy="148" r="5" fill={S} />
      <circle cx="242" cy="136" r="5" fill={S} />
    </>
  ),
};

export function VenueIllustration({ type, className = '' }: { type: VenueType; className?: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <Backdrop family={FAMILY[type]} />
      {SCENES[type]}
    </svg>
  );
}
