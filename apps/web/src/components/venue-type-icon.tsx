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
import { VenueIllustration } from './venue-illustration';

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

export function VenueTypeIcon({ type, className = 'h-4 w-4' }: { type: VenueType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * Placeholder used while venues have no approved photos (all API venues today):
 * a per-type illustration. Decorative: the venue name/type is always present
 * as text next to it.
 */
export function VenuePhotoPlaceholder({ type, className = '' }: { type: VenueType; className?: string }) {
  return (
    <div className={`overflow-hidden ${className}`} aria-hidden="true">
      <VenueIllustration type={type} className="block h-full w-full" />
    </div>
  );
}
