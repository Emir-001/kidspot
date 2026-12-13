import { applyDecorators } from '@nestjs/common';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsDefined, ValidateIf } from 'class-validator';

/**
 * Optional body field that may be omitted but NOT sent as `null`.
 *
 * `@IsOptional()` skips every validator for `null` as well as `undefined`, so
 * an explicit `null` reached the service and hit a NOT NULL column (500) or
 * was misread. Use this for fields whose column is NOT NULL or where `null`
 * has no meaning; keep `@IsOptional()` only where `null` legitimately clears
 * a nullable column.
 */
export function IsOptionalNonNull(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object: object, value: unknown) => value !== undefined),
    IsDefined({ message: '$property must not be null' }),
  );
}

const NUMERIC_STRING = /^\s*-?\d+(\.\d+)?\s*$/;

/**
 * Body number conversion: numbers pass through, numeric strings ("2", "-12.5")
 * become numbers, everything else (booleans, arrays, objects, "", "abc") is
 * left as is so the following @IsInt/@IsNumber rejects it.
 * `@Type(() => Number)` turned `true` into 1 and `[3]` into 3.
 */
export function ToNumber(): PropertyDecorator {
  return Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' && NUMERIC_STRING.test(value) ? Number(value) : value,
  );
}
