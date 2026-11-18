import { randomUUID } from 'node:crypto';

/** Accepted inbound x-request-id: 1-64 chars of [A-Za-z0-9-_]. Anything else is replaced. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const REQUEST_ID_HEADER = 'x-request-id';

export function isSafeRequestId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_REQUEST_ID.test(value);
}

/** Uses the client's x-request-id only when it is well-formed; otherwise mints a new UUID. */
export function resolveRequestId(header: string | string[] | undefined): string {
  return isSafeRequestId(header) ? header : randomUUID();
}

/** The id the logger assigned to the request (`req.id`), or a resolved one for requests that never went through it. */
export function requestIdOf(req: { id?: unknown; headers?: Record<string, unknown> }): string {
  if (isSafeRequestId(req.id)) return req.id;
  return resolveRequestId(req.headers?.[REQUEST_ID_HEADER] as string | string[] | undefined);
}
