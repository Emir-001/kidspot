import type { Metadata } from 'next';
import { ResetPasswordPage, authMetadata } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('en', 'resetPassword');

export default function Page() {
  return <ResetPasswordPage locale="en" />;
}
