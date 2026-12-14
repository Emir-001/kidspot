import { ValidationPipe, type Type } from '@nestjs/common';

/** Global body ValidationPipe, configured exactly as in src/main.ts. */
export const bodyPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

/**
 * Runs a JSON body through the production pipe. Resolves to the DTO instance
 * (with transforms applied) or rejects with BadRequestException.
 */
export function parseBody<T>(metatype: Type<T>, raw: Record<string, unknown>): Promise<T> {
  return bodyPipe.transform(raw, { type: 'body', metatype }) as Promise<T>;
}
