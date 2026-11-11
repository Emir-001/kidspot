import type { Metadata } from 'next';
import { CityTypePage, cityTypeMetadata, cityTypeStaticParams } from '@/views/city-type-page';

export const revalidate = 3600;

type Params = Promise<{ sehir: string; tur: string }>;

export function generateStaticParams() {
  return cityTypeStaticParams('tr').map(({ city, type }) => ({ sehir: city, tur: type }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { sehir, tur } = await params;
  return cityTypeMetadata('tr', sehir, tur);
}

export default async function Page({ params }: { params: Params }) {
  const { sehir, tur } = await params;
  return <CityTypePage locale="tr" citySlug={sehir} typeSlug={tur} />;
}
