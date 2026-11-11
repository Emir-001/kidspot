import {
  Blocks,
  BookOpen,
  Coffee,
  Landmark,
  MapPin,
  PawPrint,
  Trees,
  Utensils,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { VenueType } from '@/lib/types';

const ICONS: Record<VenueType, LucideIcon> = {
  restaurant: Utensils,
  cafe: Coffee,
  park: Trees,
  playground: Blocks,
  museum: Landmark,
  aquapark: Waves,
  indoor_play: Blocks,
  zoo: PawPrint,
  library: BookOpen,
  other: MapPin,
};

/** Soft tint per type for photo placeholders (decorative only). */
const TINTS: Record<VenueType, string> = {
  restaurant: 'bg-accent-soft text-accent-strong',
  cafe: 'bg-accent-soft text-accent-strong',
  park: 'bg-primary-soft text-primary',
  playground: 'bg-primary-soft text-primary',
  museum: 'bg-surface-muted text-ink-muted',
  aquapark: 'bg-primary-soft text-primary',
  indoor_play: 'bg-accent-soft text-accent-strong',
  zoo: 'bg-primary-soft text-primary',
  library: 'bg-surface-muted text-ink-muted',
  other: 'bg-surface-muted text-ink-muted',
};

export function VenueTypeIcon({ type, className = 'h-4 w-4' }: { type: VenueType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * Placeholder used while venues have no approved photos (all API venues today).
 * Decorative: the venue name/type is always present as text next to it.
 */
export function VenuePhotoPlaceholder({ type, className = '' }: { type: VenueType; className?: string }) {
  return (
    <div className={`relative flex items-center justify-center overflow-hidden ${TINTS[type]} ${className}`} aria-hidden="true">
      <svg className="absolute inset-0 h-full w-full opacity-[0.12]" viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice">
        <circle cx="170" cy="20" r="46" fill="currentColor" />
        <circle cx="18" cy="140" r="34" fill="currentColor" />
        <path d="M0 110 Q 50 80 100 105 T 200 95 V150 H0Z" fill="currentColor" />
      </svg>
      <VenueTypeIcon type={type} className="relative h-10 w-10" />
    </div>
  );
}
