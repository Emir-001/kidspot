import type { Metadata } from 'next';
import { AuthCallbackPage, authMetadata } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('tr', 'authCallback');

export default function Page() {
  return <AuthCallbackPage locale="tr" />;
}
