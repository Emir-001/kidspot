import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Same as `ThrottlerGuard` (per-IP, in-memory counters) but throws an
 * exception with an object body, so `HttpExceptionFilter` renders the usual
 * `ApiError` shape: `{ statusCode: 429, message, error: 'Too Many Requests' }`.
 * The stock `ThrottlerException` has a string body, which the filter would
 * label as 'Internal Server Error'. `Retry-After` is set by the base guard.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(): Promise<void> {
    throw new HttpException(
      {
        message: 'Too many requests, please try again later.',
        error: 'Too Many Requests',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
