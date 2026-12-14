#!/usr/bin/env node
/**
 * End-to-end check of explicit-null and numeric-input validation over HTTP
 * against a running API and a local Supabase stack:
 *
 *   PATCH /reviews/:id { comment: null } on a pending review → 400, row stays
 *   pending with its comment; POST /auth/sync { marketingOptIn: null } → 400
 *   and no users/consent rows; a valid sync afterwards does write consent rows
 *   (control); PATCH /venues/:id { name: null } as the demo admin → 400 and the
 *   venue is unchanged. Everything the script creates is removed at the end;
 *   nothing of the demo data is modified.
 *
 * Usage (repo root, API running with SUPABASE_* configured):
 *   node services/api/scripts/e2e-validation.mjs
 *
 * Config comes from env, falling back to `npx supabase status -o env`
 * (anon/service keys, API URL) and services/api/.env (DATABASE_URL):
 *   API_URL (default http://localhost:3000/api/v1), SUPABASE_URL,
 *   SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL.
 * The demo admin (README "Local demo accounts") is used for the venue PATCH.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const ADMIN_EMAIL = 'admin@kidspot.dev';
const ADMIN_PASSWORD = 'KidSpotAdmin1';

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
    status = parseEnv(
      execSync('npx supabase status -o env', { cwd: join(here, '..', '..', '..'), encoding: 'utf8' }),
    );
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
const admin = createClient(cfg.supabaseUrl, cfg.serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? ` -- ${detail}` : ''}`);
  if (!ok) failures += 1;
  return ok;
}

async function api(method, path, token, body) {
  const res = await fetch(`${cfg.apiUrl}${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      'user-agent': 'kidspot-e2e-script',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

/** Confirmed Supabase user created through the admin API (no mail round-trip), then signed in. */
async function createSignedInUser(email, password, created) {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`createUser ${email}: ${error.message}`);
  created.authUserIds.push(data.user.id);
  const client = createClient(cfg.supabaseUrl, cfg.anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw new Error(`signIn ${email}: ${signIn.error.message}`);
  return { token: signIn.data.session.access_token, userId: data.user.id };
}

async function main() {
  const year = new Date().getUTCFullYear();
  const stamp = Date.now();
  const created = { authUserIds: [], userIds: [], reviewIds: [] };
  const policy = { acceptTerms: true, acceptPrivacy: true, policyVersion: '2026-11-01' };
  const db = new pg.Client({ connectionString: cfg.databaseUrl });
  await db.connect();

  try {
    // ── Explicit null on POST /auth/sync ────────────────────────────
    const parent = await createSignedInUser(`e2e-val-${stamp}@example.com`, 'Validation-pass-123', created);
    created.userIds.push(parent.userId);

    const syncNull = await api('POST', '/auth/sync', parent.token, {
      ...policy,
      birthYear: year - 30,
      displayName: 'E2E Validation',
      marketingOptIn: null,
    });
    check('POST /auth/sync marketingOptIn: null → 400', syncNull.status === 400, `${syncNull.status} ${JSON.stringify(syncNull.body.message)}`);
    const consentsAfterNull = await db.query('SELECT count(*)::int AS n FROM consent_records WHERE user_id = $1', [parent.userId]);
    check('rejected sync wrote no consent_records rows', consentsAfterNull.rows[0].n === 0, `rows=${consentsAfterNull.rows[0].n}`);
    const profileAfterNull = await db.query('SELECT count(*)::int AS n FROM users WHERE id = $1', [parent.userId]);
    check('rejected sync created no users row', profileAfterNull.rows[0].n === 0, `rows=${profileAfterNull.rows[0].n}`);

    // Control: the same sync without the null field succeeds and writes consent rows.
    const sync = await api('POST', '/auth/sync', parent.token, {
      ...policy,
      birthYear: year - 30,
      displayName: 'E2E Validation',
      locale: 'tr',
    });
    check('control: POST /auth/sync without marketingOptIn → 200', sync.status === 200, `${sync.status}`);
    const consentsAfterSync = await db.query('SELECT count(*)::int AS n FROM consent_records WHERE user_id = $1', [parent.userId]);
    check('control: successful sync writes consent rows', consentsAfterSync.rows[0].n >= 2, `rows=${consentsAfterSync.rows[0].n}`);

    // ── Explicit null on PATCH /reviews/:id ─────────────────────────
    const venues = await api('GET', '/venues?limit=1');
    const venue = venues.body.items?.[0];
    if (!venue) throw new Error('Need at least one published venue (npm run db:seed)');

    const pendingReview = await api('POST', `/venues/${venue.id}/reviews`, parent.token, {
      overallRating: 4,
      comment: 'Kampanya için https://ornek-kampanya.com adresine bakın, süper.',
    });
    check('setup: link review → 201 pending', pendingReview.status === 201 && pendingReview.body.status === 'pending', `${pendingReview.status} ${pendingReview.body.status}`);
    created.reviewIds.push(pendingReview.body.id);
    const reviewId = pendingReview.body.id;
    const originalComment = pendingReview.body.comment;

    const commentNull = await api('PATCH', `/reviews/${reviewId}`, parent.token, { comment: null });
    check('PATCH /reviews/:id comment: null → 400', commentNull.status === 400, `${commentNull.status} ${JSON.stringify(commentNull.body.message)}`);
    const stored = await db.query('SELECT status, comment FROM reviews WHERE id = $1', [reviewId]);
    check(
      'pending review stays pending and keeps its comment after the rejected PATCH',
      stored.rows[0]?.status === 'pending' && stored.rows[0]?.comment === originalComment,
      `status=${stored.rows[0]?.status}`,
    );

    // ── Explicit null on PATCH /venues/:id (demo admin) ─────────────
    const adminClient = createClient(cfg.supabaseUrl, cfg.anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const adminSignIn = await adminClient.auth.signInWithPassword({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    if (adminSignIn.error) throw new Error(`demo admin sign-in: ${adminSignIn.error.message}`);
    const adminToken = adminSignIn.data.session.access_token;

    const detail = await api('GET', `/venues/${venue.id}`, adminToken);
    check('GET /venues/:id → 200 with version', detail.status === 200 && Number.isInteger(detail.body.version), `${detail.status} version=${detail.body.version}`);
    const nameBefore = await db.query('SELECT name, version FROM venues WHERE id = $1', [venue.id]);

    const nameNull = await api('PATCH', `/venues/${venue.id}`, adminToken, { version: detail.body.version, name: null });
    check('PATCH /venues/:id name: null (admin) → 400', nameNull.status === 400, `${nameNull.status} ${JSON.stringify(nameNull.body.message)}`);
    const nameAfter = await db.query('SELECT name, version FROM venues WHERE id = $1', [venue.id]);
    check(
      'venue unchanged after the rejected PATCH (name and version)',
      nameAfter.rows[0]?.name === nameBefore.rows[0]?.name && nameAfter.rows[0]?.version === nameBefore.rows[0]?.version,
      `name=${nameAfter.rows[0]?.name} version=${nameAfter.rows[0]?.version}`,
    );
  } finally {
    // ── Cleanup (only what this script created) ─────────────────────
    if (created.reviewIds.length) {
      await db.query('DELETE FROM reviews WHERE id = ANY($1::uuid[])', [created.reviewIds]);
    }
    const ids = [...new Set([...created.userIds, ...created.authUserIds])];
    const removed = await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
    await db.end();
    for (const id of created.authUserIds) {
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
    console.log(
      `cleanup: ${removed.rowCount} users row(s) deleted (cascade: consents, reviews), ${created.authUserIds.length} auth user(s) deleted`,
    );
  }

  console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
