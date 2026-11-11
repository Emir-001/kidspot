import type { Metadata } from 'next';
import { CityTypePage, cityTypeMetadata, cityTypeStaticParams } from '@/views/city-type-page';

export const revalidate = 3600;

type Params = Promise<{ city: string; type: string }>;

export function generateStaticParams() {
  return cityTypeStaticParams('en');
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { city, type } = await params;
  return cityTypeMetadata('en', city, type);
}

export default async function Page({ params }: { params: Params }) {
  const { city, type } = await params;
  return <CityTypePage locale="en" citySlug={city} typeSlug={type} />;
}
