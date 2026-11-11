import type { Metadata } from 'next';
import { ExplorePage, exploreMetadata, type SearchParams } from '@/views/explore-page';

export function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return exploreMetadata('en', searchParams);
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <ExplorePage locale="en" searchParams={searchParams} />;
}
