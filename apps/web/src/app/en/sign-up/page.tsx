import type { Metadata } from 'next';
import { SignUpPage, authMetadata, type AuthSearchParams } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('en', 'signUp');

export default function Page({ searchParams }: { searchParams: AuthSearchParams }) {
  return <SignUpPage locale="en" searchParams={searchParams} />;
}
