import type { Metadata } from 'next';
import { ExplorePage, exploreMetadata, type SearchParams } from '@/views/explore-page';

export function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  return exploreMetadata('tr', searchParams);
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <ExplorePage locale="tr" searchParams={searchParams} />;
}
