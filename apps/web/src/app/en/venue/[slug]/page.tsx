import type { Metadata } from 'next';
import { VenuePage, venueMetadata, venueStaticParams } from '@/views/venue-page';

export const revalidate = 3600;

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return venueStaticParams();
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return venueMetadata('en', (await params).slug);
}

export default async function Page({ params }: { params: Params }) {
  return <VenuePage locale="en" slug={(await params).slug} />;
}
