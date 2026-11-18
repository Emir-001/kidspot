import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import { REQUEST_ID_HEADER, resolveRequestId } from './request-id';

type Env = Record<string, string | undefined>;

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CENSOR = '[REDACTED]';

/**
 * Request/response details are whitelisted by the serializers below (headers
 * and bodies are never logged); these paths are the second line of defence for
 * anything else that ends up in a log object.
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-dev-user-id"]',
  'req.headers["x-dev-email"]',
  'res.headers["set-cookie"]',
  'req.body',
  'req.query.lat',
  'req.query.lng',
  'req.query.email',
  'query.lat',
  'query.lng',
  'query.email',
  'headers.authorization',
  'headers.cookie',
  'headers["x-dev-user-id"]',
  ...['email', 'password', 'token', 'accessToken', 'refreshToken', 'lat', 'lng'].flatMap((key) => [
    key,
    `*.${key}`,
    `body.${key}`,
    `req.body.${key}`,
  ]),
];

/** Path of a request URL without the query string (lat/lng/email live there). */
export function pathOf(url: string | undefined): string {
  if (!url) return '';
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

export function isHealthPath(url: string | undefined): boolean {
  return /^\/api\/v1\/health(\/|$)/.test(pathOf(url));
}

type RequestWithUser = IncomingMessage & { id?: unknown; user?: { id?: unknown } };

/** Only UUIDs are logged as userId, never an e-mail or free-form value. */
export function userIdOf(req: RequestWithUser): string | undefined {
  const id = req.user?.id;
  return typeof id === 'string' && UUID_PATTERN.test(id) ? id : undefined;
}

export function resolveLogLevel(env: Env): string {
  const level = env.LOG_LEVEL?.trim().toLowerCase();
  return level && (LOG_LEVELS as readonly string[]).includes(level) ? level : 'info';
}

/** pino-pretty is a devDependency: only NODE_ENV=development may reference it. */
export function buildLoggerParams(env: Env): Params {
  const pretty = env.NODE_ENV === 'development';
  return {
    pinoHttp: {
      level: resolveLogLevel(env),
      redact: { paths: REDACT_PATHS, censor: CENSOR },
      ...(pretty
        ? {
            transport: {
              target: 'pino-pretty',
              options: { singleLine: true, translateTime: 'SYS:HH:MM:ss.l', ignore: 'pid,hostname' },
            },
          }
        : {}),
      genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const id = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
        res.setHeader(REQUEST_ID_HEADER, id);
        return id;
      },
      autoLogging: { ignore: (req: IncomingMessage) => isHealthPath(req.url) },
      serializers: {
        req: (req: { method?: string; url?: string; originalUrl?: string }) => ({
          method: req.method,
          path: pathOf(req.originalUrl ?? req.url),
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
      // `requestId` is bound by pino-http itself (quietReqLogger + reqId key), so lines logged
      // from services during a request carry it too; userId only exists once the guard ran.
      quietReqLogger: true,
      customAttributeKeys: { reqId: 'requestId' },
      customProps: (req: IncomingMessage) => ({ userId: userIdOf(req as RequestWithUser) }),
      customLogLevel: (_req: IncomingMessage, res: ServerResponse, error?: Error) => {
        if (error || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    },
  };
}
