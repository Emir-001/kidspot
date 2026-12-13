#!/usr/bin/env node
/**
 * Race check for the venue rating aggregate (`refresh_venue_rating`, migrations
 * 004 / 014). For ROUNDS rounds it lets N parallel connections each write one
 * published review for the SAME venue at the same moment, then compares
 * `venues.review_count` / `average_rating` with the true aggregate over
 * `reviews`. Two scenarios per round:
 *
 *   insert   N connections INSERT a published review at once
 *   publish  N pending reviews are published (UPDATE status) at once
 *
 * Usage (repo root; uses its own fixture venue/users and removes them at the end):
 *   node services/api/scripts/race-rating.mjs [N=20] [ROUNDS=20]
 *
 * DATABASE_URL comes from env, falling back to services/api/.env. Refuses any
 * non-local database host. Exits 1 if any round ends with a wrong aggregate.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const N = Number(process.argv[2] ?? 20);
const ROUNDS = Number(process.argv[3] ?? 20);

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const env = readFileSync(join(here, '..', '.env'), 'utf8');
  const m = /^\s*DATABASE_URL\s*=\s*"?([^"\r\n]*)"?\s*$/m.exec(env);
  if (!m) throw new Error('DATABASE_URL is not set.');
  return m[1];
}

const url = databaseUrl();
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  throw new Error(`Refusing to run against non-local database host "${host}".`);
}

const VENUE_ID = '00000000-0000-4000-9000-000000000001';
const userId = (i) => `00000000-0000-4000-9000-${String(1000 + i).padStart(12, '0')}`;
const userIds = Array.from({ length: N }, (_, i) => userId(i));

async function connect() {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

async function setup(admin) {
  await admin.query(
    `INSERT INTO venues (id, name, venue_type, location, address, city, country, status)
     VALUES ($1, 'Race fixture venue', 'cafe',
             ST_SetSRID(ST_MakePoint(29.0, 41.0), 4326)::geography,
             'Race street 1', 'İstanbul', 'TR', 'published')
     ON CONFLICT (id) DO NOTHING`,
    [VENUE_ID],
  );
  for (const id of userIds) {
    await admin.query(
      `INSERT INTO users (id, email, display_name, role)
       VALUES ($1, $2, 'Race user', 'parent') ON CONFLICT (id) DO NOTHING`,
      [id, `race-${id.slice(-4)}@race.invalid`],
    );
  }
}

async function cleanup(admin) {
  await admin.query('DELETE FROM reviews WHERE venue_id = $1', [VENUE_ID]);
  await admin.query('DELETE FROM venues WHERE id = $1', [VENUE_ID]);
  await admin.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
}

/** Stored aggregate vs. the one recomputed from reviews right now. */
async function check(admin) {
  const { rows } = await admin.query(
    `SELECT v.review_count AS stored_count, v.average_rating::text AS stored_avg,
            (SELECT count(*)::int FROM reviews r WHERE r.venue_id = v.id AND r.status = 'published') AS true_count,
            coalesce((SELECT round(avg(r.overall_rating)::numeric, 2) FROM reviews r
                      WHERE r.venue_id = v.id AND r.status = 'published'), 0)::text AS true_avg
     FROM venues v WHERE v.id = $1`,
    [VENUE_ID],
  );
  const row = rows[0];
  return {
    ok: row.stored_count === row.true_count && Number(row.stored_avg) === Number(row.true_avg),
    ...row,
  };
}

const rating = (i, round) => ((i * 7 + round * 3) % 5) + 1;

async function round(admin, clients, roundNo, scenario) {
  await admin.query('DELETE FROM reviews WHERE venue_id = $1', [VENUE_ID]);
  if (scenario === 'insert') {
    await Promise.all(
      clients.map((client, i) =>
        client.query(
          `INSERT INTO reviews (venue_id, user_id, overall_rating, status)
           VALUES ($1, $2, $3, 'published')`,
          [VENUE_ID, userIds[i], rating(i, roundNo)],
        ),
      ),
    );
  } else {
    const { rows } = await admin.query(
      `INSERT INTO reviews (venue_id, user_id, overall_rating, status)
       SELECT $1, u, ((ord * 7 + $3) % 5) + 1, 'pending'
       FROM unnest($2::uuid[]) WITH ORDINALITY AS t(u, ord)
       RETURNING id`,
      [VENUE_ID, userIds, roundNo],
    );
    await Promise.all(
      clients.map((client, i) =>
        client.query(`UPDATE reviews SET status = 'published' WHERE id = $1`, [rows[i].id]),
      ),
    );
  }
  return check(admin);
}

async function main() {
  const admin = await connect();
  const clients = await Promise.all(userIds.map(() => connect()));
  const { rows: fn } = await admin.query(
    `SELECT position('FOR NO KEY UPDATE' IN prosrc) > 0 AS locked
     FROM pg_proc WHERE proname = 'refresh_venue_rating'`,
  );
  console.log(
    `DB ${new URL(url).pathname.slice(1)}: refresh_venue_rating ${fn[0]?.locked ? 'LOCKS the venue row (014)' : 'without venue lock (004)'}; N=${N}, rounds=${ROUNDS}`,
  );

  const failures = { insert: 0, publish: 0 };
  try {
    await setup(admin);
    for (let r = 1; r <= ROUNDS; r += 1) {
      for (const scenario of ['insert', 'publish']) {
        const result = await round(admin, clients, r, scenario);
        if (!result.ok) {
          failures[scenario] += 1;
          console.log(
            `  round ${r} ${scenario}: WRONG stored count=${result.stored_count} avg=${result.stored_avg}` +
              ` | true count=${result.true_count} avg=${result.true_avg}`,
          );
        }
      }
    }
  } finally {
    await cleanup(admin).catch((e) => console.error('cleanup failed:', e.message));
    await Promise.all([admin, ...clients].map((c) => c.end()));
  }

  console.log(
    `insert: ${ROUNDS - failures.insert}/${ROUNDS} correct, publish: ${ROUNDS - failures.publish}/${ROUNDS} correct`,
  );
  if (failures.insert + failures.publish > 0) {
    console.log('RACE DETECTED: stored aggregate diverged from the true aggregate.');
    process.exitCode = 1;
  } else {
    console.log('ALL ROUNDS CORRECT');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
