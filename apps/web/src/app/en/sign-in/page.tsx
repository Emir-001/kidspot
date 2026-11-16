import type { Metadata } from 'next';
import { SignInPage, authMetadata, type AuthSearchParams } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('en', 'signIn');

export default function Page({ searchParams }: { searchParams: AuthSearchParams }) {
  return <SignInPage locale="en" searchParams={searchParams} />;
}
