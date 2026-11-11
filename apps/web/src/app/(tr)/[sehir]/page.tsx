import type { Metadata } from 'next';
import { CityPage, cityMetadata, cityStaticParams } from '@/views/city-page';

export const revalidate = 3600;

type Params = Promise<{ sehir: string }>;

export function generateStaticParams() {
  return cityStaticParams().map((sehir) => ({ sehir }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return cityMetadata('tr', (await params).sehir);
}

export default async function Page({ params }: { params: Params }) {
  return <CityPage locale="tr" slug={(await params).sehir} />;
}
