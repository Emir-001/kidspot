import type { Metadata } from 'next';
import { ForgotPasswordPage, authMetadata } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('tr', 'forgotPassword');

export default function Page() {
  return <ForgotPasswordPage locale="tr" />;
}
