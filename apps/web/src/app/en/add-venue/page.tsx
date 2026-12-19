import type { Metadata } from 'next';
import { AddVenuePage, addVenueMetadata } from '@/views/venue-editor-pages';

export const metadata: Metadata = addVenueMetadata('en');

export default function Page() {
  return <AddVenuePage locale="en" />;
}
