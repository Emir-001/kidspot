import type { Metadata } from 'next';
import { AdminPage, adminMetadata } from '@/views/admin-page';

export const metadata: Metadata = adminMetadata('en');

export default function Page() {
  return <AdminPage locale="en" />;
}
