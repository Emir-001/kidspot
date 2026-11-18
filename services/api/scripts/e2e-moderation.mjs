#!/usr/bin/env node
/**
 * End-to-end check of moderation + purge against a running API, the local
 * Supabase stack (auth + storage) and the local Postgres:
 *
 *   admin guard (403 admin_required) → admin:grant CLI → pending review →
 *   approve → public; photo pending → hidden publicly → approve → public;
 *   photo reject → storage object deleted; photo report; report
 *   remove_content (siblings resolved); venue publish/reject/suspend;
 *   role endpoint; purge CLI (due request → users row, auth user, storage gone).
 *   Everything it creates is removed at the end.
 *
 * Usage (repo root, API running with SUPABASE_* configured):
 *   node services/api/scripts/e2e-moderation.mjs
 *
 * Config: same as e2e-auth-review.mjs (API_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
 * SUPABASE_SERVICE_ROLE_KEY via env or `npx supabase status -o env`, DATABASE_URL).
 */
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');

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
  const init = {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      'user-agent': 'kidspot-e2e-moderation',
    },
    body: body ? JSON.stringify(body) : undefined,
  };
  let res;
  try {
    res = await fetch(`${cfg.apiUrl}${path}`, init);
  } catch {
    // A pooled keep-alive socket the server already closed (idle during a CLI run): retry once.
    res = await fetch(`${cfg.apiUrl}${path}`, init);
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

// 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const year = new Date().getUTCFullYear();
const stamp = Date.now();
const policy = { acceptTerms: true, acceptPrivacy: true, policyVersion: '2026-11-01' };
const created = { authUserIds: [], storagePaths: [], venueIds: [], reportIds: [] };
const startedAt = new Date();

/** Confirmed auth user + sign-in + POST /auth/sync (no mail round trip needed here). */
async function makeUser(label, { onboard = true } = {}) {
  const email = `e2e-mod-${label}-${stamp}@example.com`;
  const password = 'Mod-pass-123456';
  const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (made.error) throw new Error(`createUser ${label}: ${made.error.message}`);
  created.authUserIds.push(made.data.user.id);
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

async function uploadPhoto(user, venueId) {
  const ticket = await api('POST', '/uploads/review-photo', user.token, { venueId, contentType: 'image/png' });
  created.storagePaths.push(ticket.body.path);
  const put = await fetch(ticket.body.signedUrl, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: PNG });
  if (!put.ok) throw new Error(`PUT photo failed: ${put.status}`);
  return ticket.body;
}

const served = async (url) => (await fetch(url)).ok;
const idsOf = (page) => (page.body.items ?? []).map((item) => item.id);

function runNpm(script, args = [], env = {}) {
  const result = spawnSync(
    'npm',
    ['run', script, '--workspace', '@kidspot/api', ...(args.length ? ['--', ...args] : [])],
    { cwd: repoRoot, encoding: 'utf8', shell: true, env: { ...process.env, ...env } },
  );
  return { code: result.status, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

async function main() {
  const db = new pg.Client({ connectionString: cfg.databaseUrl });
  await db.connect();

  try {
    const venues = await api('GET', '/venues?limit=2');
    const [venueA, venueB] = venues.body.items ?? [];
    if (!venueA || !venueB) throw new Error('Need at least two published venues (npm run db:seed)');

    const parent = await makeUser('parent');
    const adminUser = await makeUser('admin');
    const other = await makeUser('other');
    const unboarded = await makeUser('unboarded', { onboard: false });

    // ── Admin guard ─────────────────────────────────────────────────
    const anon = await api('GET', '/admin/moderation/summary');
    check('admin route without token → 401', anon.status === 401, `${anon.status}`);
    for (const [label, path, method, body] of [
      ['summary', '/admin/moderation/summary', 'GET'],
      ['reviews', '/admin/reviews', 'GET'],
      ['photos', '/admin/photos', 'GET'],
      ['venues', '/admin/venues', 'GET'],
      ['reports', '/admin/reports', 'GET'],
      ['review decision', `/admin/reviews/${venueA.id}/decision`, 'POST', { decision: 'approve' }],
      ['set role', `/admin/users/${parent.id}/role`, 'POST', { role: 'admin' }],
    ]) {
      const res = await api(method, path, parent.token, body);
      check(`parent → ${label}: 403 admin_required`, res.status === 403 && res.body.code === 'admin_required', `${res.status} ${res.body.code}`);
    }
    const unboardedRes = await api('GET', '/admin/moderation/summary', unboarded.token);
    check('user without profile → 403 admin_required', unboardedRes.status === 403 && unboardedRes.body.code === 'admin_required', `${unboardedRes.status}`);
    const preGrant = await api('GET', '/admin/moderation/summary', adminUser.token);
    check('not-yet-admin → 403 admin_required', preGrant.status === 403, `${preGrant.status}`);

    // ── admin:grant CLI ─────────────────────────────────────────────
    const remote = runNpm('admin:grant', [adminUser.email], { DATABASE_URL: 'postgres://u:p@db.example.com:5432/db' });
    check('admin:grant refuses a remote DATABASE_URL without --allow-remote', remote.code !== 0 && /Refusing to grant admin/.test(remote.out), remote.out.split('\n').find((l) => /Refusing/.test(l)) ?? remote.out.slice(-200));
    const noUser = runNpm('admin:grant', [`nobody-${stamp}@example.com`]);
    check('admin:grant unknown email → error', noUser.code !== 0 && /No active user/.test(noUser.out));
    const grant = runNpm('admin:grant', [adminUser.email]);
    check('admin:grant <email> → admin', grant.code === 0 && /is now an admin/.test(grant.out), grant.out.split('\n').find((l) => /admin/.test(l) && !/>/.test(l)) ?? '');
    const grantAgain = runNpm('admin:grant', [adminUser.email]);
    check('admin:grant is idempotent', grantAgain.code === 0 && /already an admin/.test(grantAgain.out));
    const me = await api('GET', '/users/me', adminUser.token);
    check('GET /users/me exposes role=admin', me.status === 200 && me.body.role === 'admin', `${me.body.role}`);
    const summary0 = await api('GET', '/admin/moderation/summary', adminUser.token);
    check('admin → summary 200 with four counters', summary0.status === 200 && ['pendingReviews', 'pendingPhotos', 'pendingVenues', 'openReports'].every((k) => Number.isInteger(summary0.body[k])), JSON.stringify(summary0.body));

    // ── Review: link → pending → approve ────────────────────────────
    const venueStats = async (venue) => (await api('GET', `/venues/${venue.id}`)).body.reviewCount;
    const baseCountA = await venueStats(venueA);
    const linky = await api('POST', `/venues/${venueA.id}/reviews`, parent.token, {
      overallRating: 4,
      comment: 'Kampanya için https://ornek-kampanya.com adresine bakın, süper.',
    });
    check('review with link → 201 pending', linky.status === 201 && linky.body.status === 'pending', `${linky.status} ${linky.body.status}`);
    const hidden = await api('GET', `/venues/${venueA.id}/reviews?limit=100`);
    check('pending review is not public', !idsOf(hidden).includes(linky.body.id));
    const queue = await api('GET', '/admin/reviews?limit=100', adminUser.token);
    const queued = (queue.body.items ?? []).find((r) => r.id === linky.body.id);
    check('admin queue (default pending) lists it with moderationReason=link', queue.status === 200 && queued?.moderationReason === 'link' && queued.venueSlug === venueA.slug && queued.authorName === 'E2E parent' && Array.isArray(queued.photos) && queued.reportCount === 0, JSON.stringify(queued));
    check('list shape is Paginated', ['items', 'page', 'limit', 'total', 'hasMore'].every((k) => k in queue.body));
    const badStatus = await api('GET', '/admin/reviews?status=bogus', adminUser.token);
    check('invalid status filter → 400', badStatus.status === 400, `${badStatus.status}`);
    const badDecision = await api('POST', `/admin/reviews/${linky.body.id}/decision`, adminUser.token, { decision: 'maybe' });
    check('invalid decision → 400', badDecision.status === 400, `${badDecision.status}`);
    const approve = await api('POST', `/admin/reviews/${linky.body.id}/decision`, adminUser.token, { decision: 'approve', note: 'e2e' });
    check('approve → 200 published', approve.status === 200 && approve.body.status === 'published', `${approve.status} ${approve.body.status}`);
    const visible = await api('GET', `/venues/${venueA.id}/reviews?limit=100`);
    check('approved review is public', idsOf(visible).includes(linky.body.id));
    check('venue reviewCount updated by trigger', (await venueStats(venueA)) === baseCountA + 1, `${baseCountA} → ${await venueStats(venueA)}`);
    const audit = await db.query("SELECT admin_id, action, note FROM moderation_actions WHERE target_type = 'review' AND target_id = $1", [linky.body.id]);
    check('audit row written (admin_id, approve, note)', audit.rows.length === 1 && audit.rows[0].admin_id === adminUser.id && audit.rows[0].action === 'approve' && audit.rows[0].note === 'e2e', JSON.stringify(audit.rows));
    const rejectIt = await api('POST', `/admin/reviews/${linky.body.id}/decision`, adminUser.token, { decision: 'reject' });
    check('reject → 200 rejected, aggregate back', rejectIt.body.status === 'rejected' && (await venueStats(venueA)) === baseCountA, `${rejectIt.body.status}`);
    const rejectedList = await api('GET', '/admin/reviews?status=rejected&limit=100', adminUser.token);
    check('status=rejected lists it', idsOf(rejectedList).includes(linky.body.id));
    await api('POST', `/admin/reviews/${linky.body.id}/decision`, adminUser.token, { decision: 'approve' });

    // ── Photos: pending → hidden publicly → approve ─────────────────
    const photo1 = await uploadPhoto(parent, venueB.id);
    const withPhoto = await api('POST', `/venues/${venueB.id}/reviews`, parent.token, {
      overallRating: 5,
      comment: 'Çocuklar çok eğlendi, personel ilgiliydi ve her yer tertemizdi.',
      photos: [photo1.publicUrl],
    });
    check('review with photo → 201 published; author sees the photo as pending', withPhoto.status === 201 && withPhoto.body.status === 'published' && withPhoto.body.photos?.[0] === photo1.publicUrl && withPhoto.body.photoItems?.[0]?.status === 'pending', `${withPhoto.status} ${JSON.stringify(withPhoto.body.photoItems)}`);
    const pubB = await api('GET', `/venues/${venueB.id}/reviews?limit=100`);
    const pubReview = (pubB.body.items ?? []).find((r) => r.id === withPhoto.body.id);
    check('pending photo is NOT in the public review list', !!pubReview && pubReview.photos.length === 0 && pubReview.photoItems.length === 0, JSON.stringify(pubReview?.photos));
    const mine = await api('GET', '/users/me/reviews', parent.token);
    const mineReview = (mine.body.items ?? []).find((r) => r.id === withPhoto.body.id);
    check('author sees own pending photo with status in /users/me/reviews', mineReview?.photos?.[0] === photo1.publicUrl && mineReview.photoItems?.[0]?.status === 'pending');
    const photoQueue = await api('GET', '/admin/photos?limit=100', adminUser.token);
    const queuedPhoto = (photoQueue.body.items ?? []).find((p) => p.url === photo1.publicUrl);
    check('admin photo queue lists it (AdminPhoto shape)', !!queuedPhoto && queuedPhoto.status === 'pending' && queuedPhoto.reviewId === withPhoto.body.id && queuedPhoto.venueSlug === venueB.slug && !!queuedPhoto.venueName, JSON.stringify(queuedPhoto));
    check('admin can view the photo URL', await served(queuedPhoto.url));
    const summary1 = await api('GET', '/admin/moderation/summary', adminUser.token);
    check('summary.pendingPhotos counts it', summary1.body.pendingPhotos >= 1, JSON.stringify(summary1.body));
    const approvePhoto = await api('POST', `/admin/photos/${queuedPhoto.id}/decision`, adminUser.token, { decision: 'approve' });
    check('photo approve → 200 approved', approvePhoto.status === 200 && approvePhoto.body.status === 'approved', `${approvePhoto.status}`);
    const pubB2 = await api('GET', `/venues/${venueB.id}/reviews?limit=100`);
    const pubReview2 = (pubB2.body.items ?? []).find((r) => r.id === withPhoto.body.id);
    check('approved photo IS in the public review list (with id)', pubReview2?.photos?.[0] === photo1.publicUrl && pubReview2.photoItems?.[0]?.id === queuedPhoto.id);

    // ── Photo reject → storage object deleted ───────────────────────
    const photo2 = await uploadPhoto(parent, venueB.id);
    const patched = await api('PATCH', `/reviews/${withPhoto.body.id}`, parent.token, { photos: [photo1.publicUrl, photo2.publicUrl] });
    const p2 = (patched.body.photoItems ?? []).find((p) => p.url === photo2.publicUrl);
    check('PATCH adds a new photo as pending, approved one stays approved', patched.status === 200 && p2?.status === 'pending' && patched.body.photoItems.find((p) => p.url === photo1.publicUrl)?.status === 'approved', JSON.stringify(patched.body.photoItems));
    check('pending photo object exists before the decision', await served(photo2.publicUrl));
    const rejectPhoto = await api('POST', `/admin/photos/${p2.id}/decision`, adminUser.token, { decision: 'reject' });
    check('photo reject → 200 rejected', rejectPhoto.status === 200 && rejectPhoto.body.status === 'rejected', `${rejectPhoto.status}`);
    check('rejected photo is deleted from storage', !(await served(photo2.publicUrl)));
    const afterReject = await api('GET', '/users/me/reviews', parent.token);
    const afterRejectReview = (afterReject.body.items ?? []).find((r) => r.id === withPhoto.body.id);
    check('rejected photo is removed from the review (photos[]), status visible in photoItems', !afterRejectReview.photos.includes(photo2.publicUrl) && afterRejectReview.photoItems.find((p) => p.id === p2.id)?.status === 'rejected');
    const reapprove = await api('POST', `/admin/photos/${p2.id}/decision`, adminUser.token, { decision: 'approve' });
    check('approving a rejected photo → 409 photo_rejected', reapprove.status === 409 && reapprove.body.code === 'photo_rejected', `${reapprove.status}`);
    const resend = await api('PATCH', `/reviews/${withPhoto.body.id}`, parent.token, { photos: [photo1.publicUrl, photo2.publicUrl] });
    check('re-sending a rejected photo URL does not revive it', resend.status === 200 && resend.body.photoItems.find((p) => p.id === p2.id)?.status === 'rejected' && !resend.body.photos.includes(photo2.publicUrl));

    // ── Photo report → remove_content ───────────────────────────────
    const photoReport = await api('POST', `/review-photos/${queuedPhoto.id}/report`, other.token, { reason: 'child_safety', details: 'e2e' });
    check('POST /review-photos/:id/report → 201', photoReport.status === 201 && photoReport.body.reported === true, `${photoReport.status}`);
    const photoReportAgain = await api('POST', `/review-photos/${queuedPhoto.id}/report`, other.token, { reason: 'spam' });
    check('same photo reported twice → 409 already_reported', photoReportAgain.status === 409 && photoReportAgain.body.code === 'already_reported', `${photoReportAgain.status}`);
    const reportPending = await api('POST', `/review-photos/${p2.id}/report`, other.token, { reason: 'spam' });
    check('reporting a rejected/unknown photo → 404', reportPending.status === 404, `${reportPending.status}`);
    const anonReport = await api('POST', `/review-photos/${queuedPhoto.id}/report`, undefined, { reason: 'spam' });
    check('photo report without token → 401', anonReport.status === 401, `${anonReport.status}`);
    const parentSecond = await api('POST', `/review-photos/${queuedPhoto.id}/report`, parent.token, { reason: 'other' });
    const photoReports = await api('GET', '/admin/reports?limit=100', adminUser.token);
    const photoReportRow = (photoReports.body.items ?? []).find((r) => r.targetId === queuedPhoto.id && r.reporterId === other.id);
    created.reportIds.push(...(photoReports.body.items ?? []).filter((r) => r.targetId === queuedPhoto.id).map((r) => r.id));
    check('admin reports (default open) lists the photo report with target', photoReports.status === 200 && photoReportRow?.targetType === 'photo' && photoReportRow.status === 'open' && photoReportRow.target?.url === photo1.publicUrl && photoReportRow.target.status === 'approved', JSON.stringify(photoReportRow));
    const sibling = (photoReports.body.items ?? []).find((r) => r.targetId === queuedPhoto.id && r.reporterId === parent.id);
    check('second reporter creates a second open report on the same photo', parentSecond.status === 201 && !!sibling);
    const removePhoto = await api('POST', `/admin/reports/${photoReportRow.id}/resolve`, adminUser.token, { action: 'remove_content', note: 'e2e' });
    check('resolve remove_content (photo) → resolved', removePhoto.status === 200 && removePhoto.body.status === 'resolved' && removePhoto.body.target?.status === 'rejected', `${removePhoto.status} ${JSON.stringify(removePhoto.body.target)}`);
    check('photo object deleted from storage', !(await served(photo1.publicUrl)));
    const pubB3 = await api('GET', `/venues/${venueB.id}/reviews?limit=100`);
    check('photo gone from public list', ((pubB3.body.items ?? []).find((r) => r.id === withPhoto.body.id)?.photos ?? []).length === 0);
    const resolvedList = await api('GET', '/admin/reports?status=resolved&limit=100', adminUser.token);
    check('sibling open report on the same photo is resolved too', idsOf(resolvedList).includes(sibling.id) && idsOf(resolvedList).includes(photoReportRow.id));
    const closedAgain = await api('POST', `/admin/reports/${sibling.id}/resolve`, adminUser.token, { action: 'dismiss' });
    check('resolving a closed report → 409 report_closed', closedAgain.status === 409 && closedAgain.body.code === 'report_closed', `${closedAgain.status}`);

    // ── Review report → remove_content ──────────────────────────────
    const rev1 = await api('POST', `/reviews/${withPhoto.body.id}/report`, other.token, { reason: 'offensive' });
    const rev2 = await api('POST', `/reviews/${withPhoto.body.id}/report`, adminUser.token, { reason: 'spam' });
    check('two reports on the review → 201 each', rev1.status === 201 && rev2.status === 201, `${rev1.status}/${rev2.status}`);
    const openReports = await api('GET', '/admin/reports?limit=100', adminUser.token);
    const reviewReports = (openReports.body.items ?? []).filter((r) => r.targetId === withPhoto.body.id);
    created.reportIds.push(...reviewReports.map((r) => r.id));
    check('both listed open with review target', reviewReports.length === 2 && reviewReports.every((r) => r.targetType === 'review' && r.target?.status === 'published' && r.target.title.includes(venueB.name)), JSON.stringify(reviewReports.map((r) => r.target)));
    const adminReviews = await api('GET', '/admin/reviews?status=published&limit=100', adminUser.token);
    check('AdminReview.reportCount reflects reports', (adminReviews.body.items ?? []).find((r) => r.id === withPhoto.body.id)?.reportCount === 2);
    const dismissOne = await api('POST', `/admin/reports/${reviewReports[0].id}/resolve`, adminUser.token, { action: 'dismiss' });
    check('dismiss → status dismissed, other report stays open', dismissOne.status === 200 && dismissOne.body.status === 'dismissed');
    const still = await api('GET', '/admin/reports?limit=100', adminUser.token);
    check('the other report is still open after a dismiss', idsOf(still).includes(reviewReports[1].id) && !idsOf(still).includes(reviewReports[0].id));
    const third = await api('POST', `/reviews/${withPhoto.body.id}/report`, unboarded.token, { reason: 'spam' });
    check('report by a non-onboarded user → 403 profile_incomplete', third.status === 403 && third.body.code === 'profile_incomplete', `${third.status}`);
    const removeReview = await api('POST', `/admin/reports/${reviewReports[1].id}/resolve`, adminUser.token, { action: 'remove_content' });
    check('remove_content (review) → resolved', removeReview.status === 200 && removeReview.body.status === 'resolved' && removeReview.body.target?.status === 'rejected', `${removeReview.status}`);
    const gone = await api('GET', `/venues/${venueB.id}/reviews?limit=100`);
    check('reported review is hidden from the public list', !idsOf(gone).includes(withPhoto.body.id));
    const openAfter = await api('GET', '/admin/reports?limit=100', adminUser.token);
    check('no open reports left on that review', !(openAfter.body.items ?? []).some((r) => r.targetId === withPhoto.body.id));

    // ── Venues: pending → publish / reject / suspend ────────────────
    const newVenue = (suffix) => ({
      name: `E2E Moderation Venue ${suffix} ${stamp}`,
      venueType: 'cafe',
      lat: 41.01,
      lng: 28.97,
      address: 'E2E Test Sokak 1, İstanbul',
      city: 'İstanbul',
      country: 'TR',
    });
    const v1 = await api('POST', '/venues', parent.token, newVenue('A'));
    const v2 = await api('POST', '/venues', parent.token, newVenue('B'));
    created.venueIds.push(v1.body.id, v2.body.id);
    check('POST /venues → pending, anonymous 404', v1.body.status === 'pending' && (await api('GET', `/venues/${v1.body.id}`)).status === 404);
    const pendingVenues = await api('GET', '/admin/venues?limit=100', adminUser.token);
    const adminVenue = (pendingVenues.body.items ?? []).find((v) => v.id === v1.body.id);
    check('admin venue queue lists it (AdminVenue shape)', adminVenue?.status === 'pending' && adminVenue.ownerUserId === parent.id && adminVenue.ownerDisplayName === 'E2E parent' && adminVenue.slug === v1.body.slug && adminVenue.city === 'İstanbul' && adminVenue.venueType === 'cafe' && !!adminVenue.updatedAt, JSON.stringify(adminVenue));
    const publish = await api('POST', `/admin/venues/${v1.body.id}/decision`, adminUser.token, { decision: 'publish' });
    check('publish → 200 published', publish.status === 200 && publish.body.status === 'published', `${publish.status}`);
    const pub = await api('GET', `/venues/${v1.body.id}`);
    const bySlug = await api('GET', `/venues/${v1.body.slug}`);
    const search = await api('GET', `/search?q=${encodeURIComponent(v1.body.name)}&limit=50`);
    check('published venue is public (id, slug, /search)', pub.status === 200 && bySlug.status === 200 && (search.body.items ?? []).some((v) => v.id === v1.body.id), `${pub.status}/${bySlug.status}`);
    const reject = await api('POST', `/admin/venues/${v2.body.id}/decision`, adminUser.token, { decision: 'reject', note: 'adres eksik' });
    const ownerSees = await api('GET', `/venues/${v2.body.id}`, parent.token);
    check('reject → draft; still 404 for the public, owner sees it', reject.body.status === 'draft' && (await api('GET', `/venues/${v2.body.id}`)).status === 404 && ownerSees.status === 200, `${reject.body.status}`);
    const suspend = await api('POST', `/admin/venues/${v1.body.id}/decision`, adminUser.token, { decision: 'suspend' });
    check('suspend → 200 suspended, public 404', suspend.body.status === 'suspended' && (await api('GET', `/venues/${v1.body.id}`)).status === 404, `${suspend.body.status}`);
    const suspendedList = await api('GET', '/admin/venues?status=suspended&limit=100', adminUser.token);
    check('status=suspended lists it', idsOf(suspendedList).includes(v1.body.id));
    const republish = await api('POST', `/admin/venues/${v1.body.id}/decision`, adminUser.token, { decision: 'publish' });
    check('suspended venue can be published again', republish.body.status === 'published');
    // The API has no venue report endpoint yet; seed a report row directly to cover venue remove_content.
    const venueReport = await db.query("INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ($1, 'venue', $2, 'inaccurate') RETURNING id", [other.id, v1.body.id]);
    created.reportIds.push(venueReport.rows[0].id);
    const venueRemove = await api('POST', `/admin/reports/${venueReport.rows[0].id}/resolve`, adminUser.token, { action: 'remove_content' });
    check('remove_content (venue) → venue suspended', venueRemove.body.status === 'resolved' && venueRemove.body.target?.status === 'suspended' && (await api('GET', `/venues/${v1.body.id}`)).status === 404, `${venueRemove.body.status}`);
    const unknown = await api('POST', '/admin/venues/00000000-0000-4000-8000-0000000000ff/decision', adminUser.token, { decision: 'publish' });
    check('decision on an unknown venue → 404', unknown.status === 404, `${unknown.status}`);

    // ── Roles ───────────────────────────────────────────────────────
    const own = await api('POST', `/admin/users/${adminUser.id}/role`, adminUser.token, { role: 'parent' });
    check('admin cannot change own role → 403 cannot_change_own_role', own.status === 403 && own.body.code === 'cannot_change_own_role', `${own.status} ${own.body.code}`);
    const badRole = await api('POST', `/admin/users/${other.id}/role`, adminUser.token, { role: 'superuser' });
    check('invalid role → 400', badRole.status === 400, `${badRole.status}`);
    const setOwner = await api('POST', `/admin/users/${other.id}/role`, adminUser.token, { role: 'venue_owner' });
    const otherMe = await api('GET', '/users/me', other.token);
    check('set role venue_owner → 200 and visible in /users/me', setOwner.status === 200 && setOwner.body.role === 'venue_owner' && otherMe.body.role === 'venue_owner', `${setOwner.status}`);
    const ownerAdmin = await api('GET', '/admin/moderation/summary', other.token);
    check('venue_owner is still 403 admin_required', ownerAdmin.status === 403 && ownerAdmin.body.code === 'admin_required');
    const promote = await api('POST', `/admin/users/${other.id}/role`, adminUser.token, { role: 'admin' });
    const nowAdmin = await api('GET', '/admin/moderation/summary', other.token);
    check('promoted to admin → admin routes open (role read from DB, no new token)', promote.body.role === 'admin' && nowAdmin.status === 200, `${nowAdmin.status}`);
    const demote = await api('POST', `/admin/users/${other.id}/role`, adminUser.token, { role: 'parent' });
    check('demote again → 403 on admin routes immediately', demote.body.role === 'parent' && (await api('GET', '/admin/moderation/summary', other.token)).status === 403);
    const noUserRole = await api('POST', '/admin/users/00000000-0000-4000-8000-0000000000ff/role', adminUser.token, { role: 'parent' });
    check('role for an unknown user → 404', noUserRole.status === 404, `${noUserRole.status}`);

    // ── Purge ───────────────────────────────────────────────────────
    // (a) full API flow: DELETE /users/me, then the request becomes due.
    const doomed = await makeUser('doomed');
    const doomedPhoto = await uploadPhoto(doomed, venueA.id);
    const del = await api('DELETE', '/users/me', doomed.token);
    check('DELETE /users/me → queued', del.status === 200 && !!del.body.scheduledFor, JSON.stringify(del.body));
    const notDue = runNpm('purge:deletions');
    const reqBefore = await db.query('SELECT processed_at, scheduled_for FROM deletion_requests WHERE user_id = $1', [doomed.id]);
    check('purge CLI leaves a not-yet-due request alone', notDue.code === 0 && reqBefore.rows[0]?.processed_at === null && (await db.query('SELECT 1 FROM users WHERE id = $1', [doomed.id])).rowCount === 1, notDue.out.split('\n').find((l) => l.startsWith('{')) ?? notDue.out.slice(-200));

    // (b) half-finished: soft-deleted but auth user and photo still there (as after a failed best-effort step).
    const stuck = await makeUser('stuck');
    const stuckPhoto = await uploadPhoto(stuck, venueA.id);
    await db.query("UPDATE users SET deleted_at = now(), email = id::text || '@deleted.invalid' WHERE id = $1", [stuck.id]);
    await db.query("INSERT INTO deletion_requests (user_id, scheduled_for) VALUES ($1, now() - interval '1 day')", [stuck.id]);
    await db.query("UPDATE deletion_requests SET scheduled_for = now() - interval '1 minute' WHERE user_id = $1", [doomed.id]);
    check('stuck user still has auth user + storage object before purge', !(await admin.auth.admin.getUserById(stuck.id)).error && (await served(stuckPhoto.publicUrl)));

    const purge = runNpm('purge:deletions');
    const summaryLine = purge.out.split('\n').find((l) => l.startsWith('{'));
    const parsed = summaryLine ? JSON.parse(summaryLine) : {};
    check('purge CLI exits 0 and reports purged >= 2', purge.code === 0 && parsed.locked === true && parsed.purged >= 2 && parsed.failed === 0, summaryLine ?? purge.out.slice(-300));
    for (const [label, user, photo] of [['doomed', doomed, doomedPhoto], ['stuck', stuck, stuckPhoto]]) {
      const row = await db.query('SELECT 1 FROM users WHERE id = $1', [user.id]);
      const auth = await admin.auth.admin.getUserById(user.id);
      const folder = await admin.storage.from('review-photos').list(user.id);
      const request = await db.query('SELECT processed_at, attempts, last_error FROM deletion_requests WHERE user_id = $1', [user.id]);
      check(`purge ${label}: users row gone, auth user gone, storage empty, request processed`,
        row.rowCount === 0 && (!!auth.error || !auth.data.user) && !(await served(photo.publicUrl)) && (folder.data ?? []).length === 0 &&
          request.rows.length >= 1 && request.rows.every((r) => r.processed_at !== null && r.last_error === null),
        `users=${row.rowCount} authErr=${auth.error?.message ?? 'none'} objects=${folder.data?.length} requests=${JSON.stringify(request.rows)}`);
    }
    const second = runNpm('purge:deletions');
    const secondLine = second.out.split('\n').find((l) => l.startsWith('{'));
    check('purge is idempotent: second run finds none of ours', second.code === 0 && JSON.parse(secondLine).purged === 0, secondLine);
  } finally {
    // ── Cleanup ─────────────────────────────────────────────────────
    const ids = created.authUserIds;
    await db.query('DELETE FROM reports WHERE id = ANY($1::uuid[]) OR reporter_id = ANY($2::uuid[]) OR target_id = ANY($3::uuid[])', [created.reportIds, ids, created.venueIds]);
    await db.query('DELETE FROM moderation_actions WHERE created_at >= $1', [startedAt]);
    await db.query('DELETE FROM deletion_requests WHERE user_id = ANY($1::uuid[])', [ids]);
    const removed = await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
    if (created.venueIds.length) await db.query('DELETE FROM venues WHERE id = ANY($1::uuid[])', [created.venueIds]);
    await db.end();
    if (created.storagePaths.length) await admin.storage.from('review-photos').remove(created.storagePaths);
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
    console.log(`cleanup: ${removed.rowCount} profile row(s) hard-deleted, ${created.storagePaths.length} storage path(s) removed, ${ids.length} auth user(s) deleted, ${created.venueIds.length} venue(s)`);
  }

  console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
