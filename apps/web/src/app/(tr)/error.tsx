'use client';

import { RouteError } from '@/views/route-error';

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError {...props} locale="tr" />;
}
