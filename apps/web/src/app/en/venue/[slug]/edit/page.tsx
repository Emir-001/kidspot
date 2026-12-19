import type { Metadata } from 'next';
import { EditVenuePage, editVenueMetadata } from '@/views/venue-editor-pages';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return editVenueMetadata('en', (await params).slug);
}

export default async function Page({ params }: { params: Params }) {
  return <EditVenuePage locale="en" slug={(await params).slug} />;
}
