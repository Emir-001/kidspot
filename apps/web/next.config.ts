import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Monorepo: dependencies are hoisted to the repository root.
  turbopack: {
    root: path.join(__dirname, '..', '..'),
  },
  outputFileTracingRoot: path.join(__dirname, '..', '..'),
  experimental: {
    // Turkish (`app/(tr)`) and English (`app/en`) have separate root layouts,
    // so unmatched URLs need a standalone 404 (`app/global-not-found.tsx`).
    globalNotFound: true,
  },
};

export default nextConfig;
