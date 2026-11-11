import type { Metadata, Viewport } from 'next';
import { RootShell, rootMetadata, rootViewport } from '@/views/root-shell';
import '../globals.css';

/** Root layout for English pages (`/en/...`), so `<html lang="en">` is server-rendered. */
export const metadata: Metadata = rootMetadata('en');
export const viewport: Viewport = rootViewport;

export default function EnglishRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <RootShell locale="en">{children}</RootShell>;
}
