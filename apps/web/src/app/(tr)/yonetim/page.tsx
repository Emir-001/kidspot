import type { Metadata } from 'next';
import { AdminPage, adminMetadata } from '@/views/admin-page';

export const metadata: Metadata = adminMetadata('tr');

export default function Page() {
  return <AdminPage locale="tr" />;
}
