import type { Metadata, Viewport } from 'next';
import { RootShell, rootMetadata, rootViewport } from '@/views/root-shell';
import '../globals.css';

/** Root layout for Turkish (default, unprefixed) pages. English lives in `app/en`. */
export const metadata: Metadata = rootMetadata('tr');
export const viewport: Viewport = rootViewport;

export default function TurkishRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <RootShell locale="tr">{children}</RootShell>;
}
