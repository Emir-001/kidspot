import type { Metadata } from 'next';
import { SignUpPage, authMetadata, type AuthSearchParams } from '@/views/auth-pages';

export const metadata: Metadata = authMetadata('tr', 'signUp');

export default function Page({ searchParams }: { searchParams: AuthSearchParams }) {
  return <SignUpPage locale="tr" searchParams={searchParams} />;
}
