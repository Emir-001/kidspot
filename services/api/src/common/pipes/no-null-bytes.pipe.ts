import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

function containsNull(value: unknown, depth = 0): boolean {
  if (typeof value === 'string') return value.includes('\u0000');
  if (depth > 10 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => containsNull(item, depth + 1));
  return Object.entries(value).some(
    ([key, item]) => key.includes('\u0000') || containsNull(item, depth + 1),
  );
}

/**
 * PostgreSQL text cannot hold \u0000: such a value would reach SQL and fail
 * as a 500. Reject it up front in every query/body/param, before validation.
 */
@Injectable()
export class NoNullBytesPipe implements PipeTransform {
  transform(value: unknown): unknown {
    if (containsNull(value)) {
      throw new BadRequestException({
        message: 'Input must not contain null characters.',
        error: 'Bad Request',
        code: 'invalid_input',
      });
    }
    return value;
  }
}
