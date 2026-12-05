import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

/**
 * Replaces the selection of `qb` with `expression AS "alias"` pairs, for
 * `getRawMany()` / `getRawOne()` reads. Raw rows keep exactly the keys and the
 * value types node-postgres returns (numeric/bigint as strings, DATE/TIMESTAMPTZ
 * as Date), which is what the API has always serialised.
 *
 *   selectAs(qb, { id: 'v.id', venue_type: 'v.venueType' })
 */
export function selectAs<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  columns: Record<string, string>,
): SelectQueryBuilder<T> {
  const [first, ...rest] = Object.entries(columns);
  qb.select(first[1], first[0]);
  for (const [alias, expression] of rest) qb.addSelect(expression, alias);
  return qb;
}
