import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { pathOf, userIdOf } from '../../observability/logging';
import { captureServerError } from '../../observability/sentry';
import { requestIdOf } from '../../observability/request-id';

/**
 * Normalises every error into the shared `ApiError` shape so the Flutter
 * client only has to parse one format.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = requestIdOf(request);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const payload = body as { message?: string | string[]; error?: string; code?: unknown };
        message = payload.message ?? exception.message;
        error = payload.error ?? exception.name;
        // Machine-readable reason (e.g. 'age_restricted') for clients to branch on.
        code = typeof payload.code === 'string' ? payload.code : undefined;
      }
    } else {
      this.logger.error(
        `Unhandled error on ${request.method} ${pathOf(request.originalUrl ?? request.url)}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // Only server-side failures reach Sentry; 4xx are client errors.
    if (status >= 500) {
      captureServerError(exception, { requestId, userId: userIdOf(request) });
    }

    response.status(status).json({
      statusCode: status,
      message,
      error,
      ...(code ? { code } : {}),
      requestId,
    });
  }
}
