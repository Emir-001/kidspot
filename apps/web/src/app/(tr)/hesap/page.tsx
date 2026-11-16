import type { Metadata } from 'next';
import { AccountPage, authMetadata } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('tr', 'account');

export default function Page() {
  return <AccountPage locale="tr" />;
}
