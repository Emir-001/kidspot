import { manifestResponse } from '@/lib/web-manifest';

export const dynamic = 'force-static';

export function GET(): Response {
  return manifestResponse('en');
}
