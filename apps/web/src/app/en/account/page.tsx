import type { Metadata } from 'next';
import { AccountPage, authMetadata } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('en', 'account');

export default function Page() {
  return <AccountPage locale="en" />;
}
