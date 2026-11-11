import type { Metadata } from 'next';
import { CityPage, cityMetadata, cityStaticParams } from '@/views/city-page';

export const revalidate = 3600;

type Params = Promise<{ city: string }>;

export function generateStaticParams() {
  return cityStaticParams().map((city) => ({ city }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return cityMetadata('en', (await params).city);
}

export default async function Page({ params }: { params: Params }) {
  return <CityPage locale="en" slug={(await params).city} />;
}
