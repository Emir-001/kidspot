'use client';

import { ExploreError } from '@/views/explore-error';

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ExploreError {...props} locale="en" />;
}
