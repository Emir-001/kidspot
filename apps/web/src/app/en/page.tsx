import type { Metadata } from 'next';
import { HomePage, homeMetadata } from '@/views/home-page';

export const revalidate = 3600;

export const metadata: Metadata = homeMetadata('en');

export default function Page() {
  return <HomePage locale="en" />;
}
