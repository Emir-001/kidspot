#!/usr/bin/env node
/**
 * Concurrency check against a running API, the local Supabase stack (auth + storage)
 * and the local Postgres. Every scenario fires its requests together with Promise.all,
 * so they reach the API at the same time, and each scenario is repeated ITERATIONS times
 * to catch flaky races:
 *
 *   a. two admins resolve the same report at once → exactly one 200, one 409 report_closed,
 *      exactly one moderation_actions audit row
 *   b. approve vs reject the same pending photo at once → a serialised outcome. Either
 *      reject first (approve → 409 photo_rejected) or approve first (reject still 200: it
 *      overrides an approval). In both cases the photo ends `rejected`, its storage object
 *      is gone and there is one audit row per 200 response.
 *   c. the same user marks the same review helpful 5× at once → helpful_count +1, one vote row
 *   d. the same user submits two reviews for the same venue at once → exactly one 201,
 *      the other 409 review_exists, exactly one reviews row
 *   e. two parallel POST /auth/sync for the same new user → both 200, exactly one users row
 *
 * Everything it creates (auth users, profiles, reviews, photos, reports, audit rows,
 * storage objects) is removed at the end.
 *
 * Usage (repo root, API running with SUPABASE_* configured):
 *   node services/api/scripts/e2e-concurrency.mjs
 *
 * Config: same as e2e-moderation.mjs (API_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
 * SUPABASE_SERVICE_ROLE_KEY via env or `npx supabase status -o env`, DATABASE_URL from
 * services/api/.env). Secret keys are never printed.
 *
 * Note: review writes are throttled to 10/min per IP (RATE_LIMITS.reviewWrite). The script
 * paces those POSTs itself so the throttle does not turn the race into 429s.
 */
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');

const ITERATIONS = 5;
const WRITE_LIMIT = 10;
const WRITE_WINDOW_MS = 60_000;

// 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function loadConfig() {
  let status = {};
  if (!process.env.SUPABASE_ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    status = parseEnv(execSync('npx supabase status -o env', { cwd: repoRoot, encoding: 'utf8' }));
  }
  let apiEnv = {};
  try {
    apiEnv = parseEnv(readFileSync(join(here, '..', '.env'), 'utf8'));
  } catch {
    /* optional */
  }
  const cfg = {
    apiUrl: process.env.API_URL ?? 'http://localhost:3000/api/v1',
    supabaseUrl: process.env.SUPABASE_URL ?? status.API_URL ?? apiEnv.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY ?? status.ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? status.SERVICE_ROLE_KEY,
    databaseUrl: process.env.DATABASE_URL ?? apiEnv.DATABASE_URL,
  };
  for (const [key, value] of Object.entries(cfg)) {
    if (!value) throw new Error(`Missing config: ${key}`);
  }
  return cfg;
}

const cfg = loadConfig();
const supa = createClient(cfg.supabaseUrl, cfg.serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const db = new pg.Client({ connectionString: cfg.databaseUrl });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const year = new Date().getUTCFullYear();
const stamp = Date.now();
const policy = { acceptTerms: true, acceptPrivacy: true, policyVersion: '2026-11-01' };
const created = { userIds: [], reviewIds: [], photoIds: [], storagePaths: [] };
const results = [];

async function api(method, path, token, body) {
  const init = {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      'user-agent': 'kidspot-e2e-concurrency',
    },
    body: body ? JSON.stringify(body) : undefined,
  };
  let res;
  for (let attempt = 1; ; attempt += 1) {
    try {
      res = await fetch(`${cfg.apiUrl}${path}`, init);
      break;
    } catch (error) {
      // Connection refused: the API is reloading (watch mode). Nothing reached the server, so a retry is safe.
      if (attempt >= 6 || error.cause?.code !== 'ECONNREFUSED') throw error;
      console.log(`  (API not reachable, retrying ${method} ${path} in 3s)`);
      await sleep(3000);
    }
  }
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

/** Client-side pacing for the per-IP review write throttle (10 per minute). */
const writeLog = { reviews: [], reports: [] };
async function paced(route) {
  const log = writeLog[route];
  for (;;) {
    const now = Date.now();
    while (log.length && now - log[0] >= WRITE_WINDOW_MS) log.shift();
    if (log.length < WRITE_LIMIT) break;
    await sleep(log[0] + WRITE_WINDOW_MS - now + 100);
  }
  log.push(Date.now());
}

/**
 * Fires `calls` (each returns a promise) at the same time. When `route` is given, every call
 * first passes the pacing for that throttled route.
 */
async function burst(route, calls) {
  if (route) for (let i = 0; i < calls.length; i += 1) await paced(route);
  return Promise.all(calls.map((call) => call()));
}

async function one(sql, params = []) {
  const { rows } = await db.query(sql, params);
  return rows[0];
}

async function served(url) {
  return (await fetch(url)).ok;
}

/** Confirmed auth user + sign-in + (optionally) POST /auth/sync. */
async function makeUser(label, { onboard = true } = {}) {
  const email = `e2e-conc-${label}-${stamp}@example.com`;
  const password = 'Conc-pass-123456';
  const made = await supa.auth.admin.createUser({ email, password, email_confirm: true });
  if (made.error) throw new Error(`createUser ${label}: ${made.error.message}`);
  created.userIds.push(made.data.user.id);
  const client = createClient(cfg.supabaseUrl, cfg.anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw new Error(`signIn ${label}: ${signIn.error.message}`);
  const token = signIn.data.session.access_token;
  if (onboard) {
    const sync = await api('POST', '/auth/sync', token, {
      ...policy,
      birthYear: year - 30,
      displayName: `E2E ${label}`,
      locale: 'tr',
    });
    if (sync.status !== 200) throw new Error(`sync ${label}: ${sync.status} ${JSON.stringify(sync.body)}`);
  }
  return { id: made.data.user.id, email, token };
}

function runNpm(script, args = []) {
  const result = spawnSync(
    'npm',
    ['run', script, '--workspace', '@kidspot/api', ...(args.length ? ['--', ...args] : [])],
    { cwd: repoRoot, encoding: 'utf8', shell: true },
  );
  return { code: result.status, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

/** Runs one scenario: every iteration is isolated; PASS only when all of them pass. */
async function runScenario(label, title, iteration, setup = async () => undefined) {
  console.log(`\n${label}. ${title}`);
  let passed = 0;
  try {
    const context = await setup();
    for (let i = 1; i <= ITERATIONS; i += 1) {
      let outcome;
      try {
        outcome = await iteration(context, i);
      } catch (error) {
        outcome = { ok: false, detail: `exception: ${error.message}` };
      }
      if (outcome.ok) passed += 1;
      console.log(`  #${i} ${outcome.ok ? 'ok  ' : 'FAIL'} ${outcome.detail}`);
    }
  } catch (error) {
    console.log(`  setup failed: ${error.message}`);
  }
  const ok = passed === ITERATIONS;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}. ${title} (${passed}/${ITERATIONS} iterations)`);
  results.push({ label, ok });
}

/** Admins and a venue shared by every scenario. */
async function setupShared() {
  const venues = await api('GET', '/venues?limit=1');
  const venue = venues.body.items?.[0];
  if (!venue) throw new Error('Need at least one published venue (npm run db:seed)');
  const reporter = await makeUser('reporter');
  const adminA = await makeUser('admin-a');
  const adminB = await makeUser('admin-b');
  for (const admin of [adminA, adminB]) {
    const grant = runNpm('admin:grant', [admin.email]);
    if (grant.code !== 0 || !/is now an admin|already an admin/.test(grant.out)) {
      throw new Error(`admin:grant failed: ${grant.out.slice(-300)}`);
    }
  }
  return { venue, reporter, adminA, adminB };
}

async function main() {
  await db.connect();
  let shared;
  try {
    shared = await setupShared();
  } catch (error) {
    console.log(`setup failed: ${error.message}`);
    results.push({ label: 'setup', ok: false });
  }

  try {
    if (shared) {
      const { venue, reporter, adminA, adminB } = shared;

      // ── a. Two admins resolve the same report at once ───────────────
      await runScenario(
        'a',
        'two admins resolve the same report at the same time (remove_content)',
        async (_ctx, i) => {
          const reviewer = await makeUser(`ra${i}`);
          const [review] = await burst('reviews', [
            () =>
              api('POST', `/venues/${venue.id}/reviews`, reviewer.token, {
                overallRating: 4,
                comment: `Eşzamanlı çözme testi ${i}: mekan güzeldi, çocuklar eğlendi.`,
              }),
          ]);
          if (review.status !== 201) return { ok: false, detail: `review → ${review.status}` };
          created.reviewIds.push(review.body.id);

          const [report] = await burst('reports', [
            () => api('POST', `/reviews/${review.body.id}/report`, reporter.token, { reason: 'spam' }),
          ]);
          if (report.status !== 201) return { ok: false, detail: `report → ${report.status}` };
          const row = await one('SELECT id FROM reports WHERE target_type = $1 AND target_id = $2', [
            'review',
            review.body.id,
          ]);

          const resolve = (admin) => () =>
            api('POST', `/admin/reports/${row.id}/resolve`, admin.token, {
              action: 'remove_content',
              note: `e2e race ${i}`,
            });
          const [r1, r2] = await burst(null, [resolve(adminA), resolve(adminB)]);
          const winners = [r1, r2].filter((r) => r.status === 200);
          const losers = [r1, r2].filter((r) => r.status === 409 && r.body.code === 'report_closed');
          const audit = await one(
            'SELECT count(*)::int AS n FROM moderation_actions WHERE target_type = $1 AND target_id = $2 AND action = $3',
            ['review', review.body.id, 'remove_content'],
          );
          const reportRow = await one('SELECT status FROM reports WHERE id = $1', [row.id]);
          const ok =
            winners.length === 1 &&
            losers.length === 1 &&
            audit.n === 1 &&
            reportRow.status === 'resolved';
          return {
            ok,
            detail: `statuses ${r1.status}+${r2.status}, report=${reportRow.status}, audit rows=${audit.n}`,
          };
        },
      );

      // ── b. Approve vs reject the same pending photo ─────────────────
      await runScenario(
        'b',
        'approve vs reject the same pending photo at the same time',
        async (_ctx, i) => {
          const reviewer = await makeUser(`pr${i}`);
          const ticket = await api('POST', '/uploads/review-photo', reviewer.token, {
            venueId: venue.id,
            contentType: 'image/png',
          });
          if (ticket.status !== 201) return { ok: false, detail: `upload ticket → ${ticket.status}` };
          created.storagePaths.push(ticket.body.path);
          const put = await fetch(ticket.body.signedUrl, {
            method: 'PUT',
            headers: { 'content-type': 'image/png' },
            body: PNG,
          });
          if (!put.ok) return { ok: false, detail: `photo PUT → ${put.status}` };

          const [review] = await burst('reviews', [
            () =>
              api('POST', `/venues/${venue.id}/reviews`, reviewer.token, {
                overallRating: 5,
                comment: `Fotoğraflı eşzamanlılık testi ${i}: mekan çok temizdi.`,
                photos: [ticket.body.publicUrl],
              }),
          ]);
          if (review.status !== 201) return { ok: false, detail: `review → ${review.status}` };
          created.reviewIds.push(review.body.id);
          const photo = await one('SELECT id, status FROM review_photos WHERE review_id = $1', [review.body.id]);
          if (!photo || photo.status !== 'pending') return { ok: false, detail: `photo not pending: ${photo?.status}` };
          created.photoIds.push(photo.id);

          const decide = (admin, decision) => () =>
            api('POST', `/admin/photos/${photo.id}/decision`, admin.token, {
              decision,
              note: `e2e race ${i}`,
            });
          const [approve, reject] = await burst(null, [decide(adminA, 'approve'), decide(adminB, 'reject')]);
          const final = await one('SELECT status FROM review_photos WHERE id = $1', [photo.id]);
          const audit = await one(
            'SELECT count(*)::int AS n FROM moderation_actions WHERE target_type = $1 AND target_id = $2',
            ['photo', photo.id],
          );
          const gone = !(await served(ticket.body.publicUrl));
          const successes = [approve, reject].filter((r) => r.status === 200).length;

          let order = null;
          if (reject.status === 200 && approve.status === 409 && approve.body.code === 'photo_rejected') {
            order = 'reject first';
          } else if (approve.status === 200 && reject.status === 200) {
            order = 'approve first';
          }
          const ok = order !== null && final.status === 'rejected' && gone && audit.n === successes;
          return {
            ok,
            detail: `approve=${approve.status} reject=${reject.status} (${order ?? 'NOT SERIALISED'}), final=${final.status}, storage gone=${gone}, audit rows=${audit.n}`,
          };
        },
      );

      // ── c. Same user marks the same review helpful 5x at once ──────
      await runScenario(
        'c',
        'the same user marks the same review helpful 5 times in parallel → helpful_count +1',
        async (ctx, i) => {
          const voter = await makeUser(`hv${i}`);
          const before = (await one('SELECT helpful_count FROM reviews WHERE id = $1', [ctx.reviewId])).helpful_count;
          const responses = await burst(
            null,
            Array.from({ length: 5 }, () => () => api('POST', `/reviews/${ctx.reviewId}/helpful`, voter.token)),
          );
          const after = (await one('SELECT helpful_count FROM reviews WHERE id = $1', [ctx.reviewId])).helpful_count;
          const votes = (
            await one('SELECT count(*)::int AS n FROM review_helpful WHERE review_id = $1 AND user_id = $2', [
              ctx.reviewId,
              voter.id,
            ])
          ).n;
          const allSuccess = responses.every((r) => r.status >= 200 && r.status < 300);
          return {
            ok: after - before === 1 && votes === 1 && allSuccess,
            detail: `helpful_count ${before}→${after}, vote rows=${votes}, statuses ${responses.map((r) => r.status).join(',')}`,
          };
        },
        async () => {
          const author = await makeUser('hauthor');
          const [review] = await burst('reviews', [
            () =>
              api('POST', `/venues/${venue.id}/reviews`, author.token, {
                overallRating: 4,
                comment: 'Beğenilme yarışı testi: mekan ve personel harikaydı.',
              }),
          ]);
          if (review.status !== 201) throw new Error(`review → ${review.status}`);
          created.reviewIds.push(review.body.id);
          return { reviewId: review.body.id };
        },
      );

      // ── d. Same user submits two reviews for the same venue at once ─
      await runScenario(
        'd',
        'the same user submits two reviews for the same venue at the same time',
        async (_ctx, i) => {
          const user = await makeUser(`dr${i}`);
          const body = (n) => ({
            overallRating: 4,
            comment: `Çift yorum testi ${i}-${n}: aynı kullanıcı aynı anda iki kez gönderiyor.`,
          });
          const [r1, r2] = await burst('reviews', [
            () => api('POST', `/venues/${venue.id}/reviews`, user.token, body(1)),
            () => api('POST', `/venues/${venue.id}/reviews`, user.token, body(2)),
          ]);
          for (const r of [r1, r2]) if (r.status === 201) created.reviewIds.push(r.body.id);
          const created201 = [r1, r2].filter((r) => r.status === 201).length;
          const duplicate409 = [r1, r2].filter((r) => r.status === 409 && r.body.code === 'review_exists').length;
          const rows = (
            await one('SELECT count(*)::int AS n FROM reviews WHERE user_id = $1 AND venue_id = $2', [
              user.id,
              venue.id,
            ])
          ).n;
          return {
            ok: created201 === 1 && duplicate409 === 1 && rows === 1,
            detail: `statuses ${r1.status}+${r2.status} (${r1.body.code ?? r1.body.status ?? ''}/${r2.body.code ?? r2.body.status ?? ''}), reviews rows=${rows}`,
          };
        },
      );

      // ── e. Two parallel /auth/sync for the same new user ───────────
      await runScenario('e', 'two parallel POST /auth/sync for the same new user', async (_ctx, i) => {
        const user = await makeUser(`sy${i}`, { onboard: false });
        const body = { ...policy, birthYear: year - 30, displayName: `E2E Sync ${i}`, locale: 'tr' };
        const [s1, s2] = await burst(null, [
          () => api('POST', '/auth/sync', user.token, body),
          () => api('POST', '/auth/sync', user.token, body),
        ]);
        const rows = (await one('SELECT count(*)::int AS n FROM users WHERE id = $1', [user.id])).n;
        const ok =
          s1.status === 200 && s2.status === 200 && s1.body.onboarded === true && s2.body.onboarded === true && rows === 1;
        return { ok, detail: `statuses ${s1.status}+${s2.status}, users rows=${rows}` };
      });
    }
  } finally {
    // ── Cleanup ───────────────────────────────────────────────────────
    const userIds = [...new Set(created.userIds)];
    const targetIds = [...new Set([...created.userIds, ...created.reviewIds, ...created.photoIds])];
    await db.query('DELETE FROM reports WHERE reporter_id = ANY($1::uuid[]) OR target_id = ANY($2::uuid[])', [
      userIds,
      created.reviewIds,
    ]);
    // moderation_actions has no FK to users (admin_id is SET NULL), so rows are removed explicitly.
    await db.query('DELETE FROM moderation_actions WHERE admin_id = ANY($1::uuid[]) OR target_id = ANY($2::uuid[])', [
      userIds,
      targetIds,
    ]);
    const removed = await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
    await db.end();
    if (created.storagePaths.length) await supa.storage.from('review-photos').remove(created.storagePaths);
    for (const id of userIds) await supa.auth.admin.deleteUser(id).catch(() => undefined);
    console.log(
      `\ncleanup: ${removed.rowCount} profile row(s) hard-deleted (cascade: reviews, photos, votes), ` +
        `${created.storagePaths.length} storage path(s), ${userIds.length} auth user(s)`,
    );
  }

  console.log('\nSummary:');
  for (const { label, ok } of results) console.log(`  ${ok ? 'PASS' : 'FAIL'} ${label}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? '\nALL CHECKS PASSED' : `\n${failed} CHECK(S) FAILED`);
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
