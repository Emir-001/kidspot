#!/usr/bin/env node
/**
 * End-to-end check of the real Supabase sign-in + review flow against a
 * running API and a local Supabase stack:
 *
 *   sign-up (email confirmation via Mailpit) → sign-in → POST /auth/sync
 *   (17 → 403, 30 → 200) → GET /users/me → photo upload to a signed URL →
 *   reviews (clean → published, link → pending, duplicate → 409, PATCH) →
 *   listings → DELETE /users/me. Everything it creates is removed at the end.
 *
 * Usage (repo root, API running with SUPABASE_* configured):
 *   node services/api/scripts/e2e-auth-review.mjs
 *
 * Config comes from env, falling back to `npx supabase status -o env`
 * (anon/service keys, API URL) and services/api/.env (DATABASE_URL):
 *   API_URL (default http://localhost:3000/api/v1), SUPABASE_URL,
 *   SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, MAILPIT_URL
 *   (default http://127.0.0.1:54324), DATABASE_URL.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));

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
    mailpitUrl: process.env.MAILPIT_URL ?? status.MAILPIT_URL ?? status.INBUCKET_URL ?? 'http://127.0.0.1:54324',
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

/** Public aggregates of a venue as /venues/:id and /search expose them. */
async function venueStats(venue) {
  const detail = await api('GET', `/venues/${venue.id}`);
  const search = await api('GET', `/search?q=${encodeURIComponent(venue.name)}&limit=50`);
  const hit = (search.body.items ?? []).find((item) => item.id === venue.id);
  return {
    reviewCount: detail.body.reviewCount,
    averageRating: detail.body.averageRating,
    categoryRatings: detail.body.categoryRatings,
    searchReviewCount: hit?.reviewCount ?? null,
    searchAverageRating: hit?.averageRating ?? null,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls Mailpit for the signup mail and returns the confirmation link. */
async function confirmationLink(email) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const search = await fetch(
      `${cfg.mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
    ).then((r) => r.json());
    const id = search.messages?.[0]?.ID;
    if (id) {
      const message = await fetch(`${cfg.mailpitUrl}/api/v1/message/${id}`).then((r) => r.json());
      const source = `${message.Text ?? ''}\n${message.HTML ?? ''}`.replace(/&amp;/g, '&');
      const link = /https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/.exec(source)?.[0];
      if (link) return { link, mailId: id };
    }
    await sleep(500);
  }
  throw new Error(`No confirmation mail for ${email} in Mailpit`);
}

/** Real sign-up: password sign-up, confirm through the mailed link, sign in. */
async function signUpConfirmed(email, password, created) {
  const client = createClient(cfg.supabaseUrl, cfg.anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signUp = await client.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: 'http://localhost:3001/auth/callback' },
  });
  if (signUp.error) throw new Error(`signUp ${email}: ${signUp.error.message}`);
  created.authUserIds.push(signUp.data.user.id);
  check(`signUp ${email}`, !signUp.data.session, 'no session until the email is confirmed');

  const early = await client.auth.signInWithPassword({ email, password });
  check('sign-in before confirmation is refused', !!early.error, early.error?.message);

  const { link, mailId } = await confirmationLink(email);
  created.mailIds.push(mailId);
  const verify = await fetch(link, { redirect: 'manual' });
  const location = verify.headers.get('location') ?? '';
  check(
    'confirmation link from Mailpit verifies the email',
    verify.status >= 300 && verify.status < 400 && location.includes('access_token='),
    `${verify.status} → ${location.split('#')[0]}`,
  );

  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw new Error(`signIn ${email}: ${signIn.error.message}`);
  const header = JSON.parse(Buffer.from(signIn.data.session.access_token.split('.')[0], 'base64url'));
  check('sign-in after confirmation', true, `token alg=${header.alg}, sub=${signIn.data.user.id}`);
  return { token: signIn.data.session.access_token, userId: signIn.data.user.id };
}

// 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function main() {
  const year = new Date().getUTCFullYear();
  const stamp = Date.now();
  const created = {
    authUserIds: [],
    profileIds: [],
    storagePaths: [],
    mailIds: [],
    venueIds: [],
    reportTargetIds: [],
  };
  const policy = { acceptTerms: true, acceptPrivacy: true, policyVersion: '2026-11-01' };

  try {
    // ── Under-18 ────────────────────────────────────────────────────
    const minor = await signUpConfirmed(`e2e-minor-${stamp}@example.com`, 'Minor-pass-123', created);
    const minorSync = await api('POST', '/auth/sync', minor.token, { ...policy, birthYear: year - 17 });
    check('POST /auth/sync 17y → 403 age_restricted', minorSync.status === 403 && minorSync.body.code === 'age_restricted', JSON.stringify(minorSync.body));
    const minorAuth = await admin.auth.admin.getUserById(minor.userId);
    check('17y: Supabase auth user deleted', !!minorAuth.error || !minorAuth.data.user, minorAuth.error?.message);
    const minorMe = await api('GET', '/users/me', minor.token);
    check('17y: GET /users/me → 404 profile_incomplete (no profile row)', minorMe.status === 404 && minorMe.body.code === 'profile_incomplete', `${minorMe.status}`);

    // ── Adult ───────────────────────────────────────────────────────
    const adult = await signUpConfirmed(`e2e-adult-${stamp}@example.com`, 'Adult-pass-123', created);
    created.profileIds.push(adult.userId);

    const preMe = await api('GET', '/users/me', adult.token);
    check('before sync: GET /users/me → 404 profile_incomplete', preMe.status === 404 && preMe.body.code === 'profile_incomplete', `${preMe.status}`);

    const venues = await api('GET', '/venues?limit=2', undefined);
    const [venueA, venueB] = venues.body.items ?? [];
    if (!venueA || !venueB) throw new Error('Need at least two published venues (npm run db:seed)');
    const baselineA = await venueStats(venueA);
    const baselineB = await venueStats(venueB);

    const preReview = await api('POST', `/venues/${venueA.id}/reviews`, adult.token, {
      overallRating: 5,
      comment: 'Bu yorum onboarding olmadan gönderilmemeli, test.',
    });
    check('before sync: POST review → 403 profile_incomplete', preReview.status === 403 && preReview.body.code === 'profile_incomplete', `${preReview.status}`);

    const badSync = await api('POST', '/auth/sync', adult.token, { birthYear: year - 30, policyVersion: '2026-11-01' });
    check('POST /auth/sync without acceptTerms/acceptPrivacy → 400', badSync.status === 400, JSON.stringify(badSync.body.message));

    const sync = await api('POST', '/auth/sync', adult.token, {
      ...policy,
      birthYear: year - 30,
      displayName: 'E2E Ebeveyn',
      locale: 'tr',
      marketingOptIn: false,
    });
    check('POST /auth/sync 30y → 200 onboarded', sync.status === 200 && sync.body.onboarded === true && sync.body.ageVerified === true, `${sync.status} ${JSON.stringify(sync.body)}`);

    const me = await api('GET', '/users/me', adult.token);
    check('GET /users/me → 200 onboarded=true', me.status === 200 && me.body.onboarded === true && me.body.displayName === 'E2E Ebeveyn', JSON.stringify(me.body));

    // ── Photo upload ────────────────────────────────────────────────
    const ticket = await api('POST', '/uploads/review-photo', adult.token, { venueId: venueA.id, contentType: 'image/png' });
    check('POST /uploads/review-photo → ticket', ticket.status === 201 && !!ticket.body.signedUrl, `${ticket.status} path=${ticket.body.path}`);
    created.storagePaths.push(ticket.body.path);

    const put = await fetch(ticket.body.signedUrl, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: PNG });
    check('PUT PNG to signed upload URL', put.ok, `${put.status} ${await put.text()}`);

    const publicGet = await fetch(ticket.body.publicUrl);
    const bytes = Buffer.from(await publicGet.arrayBuffer());
    check('public URL serves the uploaded PNG', publicGet.ok && bytes.equals(PNG), `${publicGet.status} ${publicGet.headers.get('content-type')} ${bytes.length}B`);

    const gifTicket = await api('POST', '/uploads/review-photo', adult.token, { venueId: venueA.id, contentType: 'image/gif' });
    check('upload ticket for image/gif → 400', gifTicket.status === 400, `${gifTicket.status}`);

    // ── Reviews ─────────────────────────────────────────────────────
    const clean = await api('POST', `/venues/${venueA.id}/reviews`, adult.token, {
      overallRating: 5,
      funRating: 5,
      comment: 'Çocuklar çok eğlendi, personel ilgiliydi ve her yer tertemizdi.',
      photos: [ticket.body.publicUrl],
    });
    check('clean review → 201 published with photo', clean.status === 201 && clean.body.status === 'published' && clean.body.photos?.[0] === ticket.body.publicUrl, `${clean.status} status=${clean.body.status}`);

    const dup = await api('POST', `/venues/${venueA.id}/reviews`, adult.token, {
      overallRating: 3,
      comment: 'İkinci yorum denemesi, bu reddedilmeli çünkü zaten var.',
    });
    check('second review on same venue → 409 review_exists', dup.status === 409 && dup.body.code === 'review_exists', `${dup.status}`);

    const foreign = await api('POST', `/venues/${venueB.id}/reviews`, adult.token, {
      overallRating: 4,
      comment: 'Fotoğraf başka bir yerden geliyor, kabul edilmemeli.',
      photos: ['https://example.com/cat.png'],
    });
    check('foreign photo URL → 400 invalid_photo_url', foreign.status === 400 && foreign.body.code === 'invalid_photo_url', `${foreign.status}`);

    const wrongVenue = await api('POST', `/venues/${venueB.id}/reviews`, adult.token, {
      overallRating: 4,
      comment: 'Başka mekan için alınmış foto, kabul edilmemeli.',
      photos: [ticket.body.publicUrl],
    });
    check('photo minted for another venue → 400 invalid_photo_url', wrongVenue.status === 400 && wrongVenue.body.code === 'invalid_photo_url', `${wrongVenue.status}`);

    const linky = await api('POST', `/venues/${venueB.id}/reviews`, adult.token, {
      overallRating: 4,
      comment: 'Kampanya için https://ornek-kampanya.com adresine bakın, süper.',
    });
    check('review with a link → 201 pending', linky.status === 201 && linky.body.status === 'pending', `${linky.status} status=${linky.body.status}`);

    const publicA = await api('GET', `/venues/${venueA.id}/reviews?limit=50`);
    check('published review appears in GET /venues/:id/reviews', publicA.body.items?.some((r) => r.id === clean.body.id) === true, `total=${publicA.body.total}`);
    const publicB = await api('GET', `/venues/${venueB.id}/reviews?limit=50`);
    check('pending review is hidden from the public list', publicB.body.items?.some((r) => r.id === linky.body.id) === false);

    const mine = await api('GET', '/users/me/reviews', adult.token);
    check(
      'GET /users/me/reviews → both reviews with status',
      mine.status === 200 && mine.body.total === 2,
      (mine.body.items ?? []).map((r) => `${r.venueSlug}:${r.status}`).join(', '),
    );

    const patched = await api('PATCH', `/reviews/${linky.body.id}`, adult.token, {
      comment: 'Linki kaldırdım; mekan gerçekten çok güzel ve temizdi.',
      overallRating: 5,
    });
    check('PATCH /reviews/:id clean edit → published', patched.status === 200 && patched.body.status === 'published' && patched.body.overallRating === 5, `${patched.status} status=${patched.body.status}`);

    const beforeDeleteA = await venueStats(venueA);
    const beforeDeleteB = await venueStats(venueB);
    check(
      'both published reviews counted in venue detail + /search',
      beforeDeleteA.reviewCount === baselineA.reviewCount + 1 &&
        beforeDeleteB.reviewCount === baselineB.reviewCount + 1 &&
        beforeDeleteA.searchReviewCount === beforeDeleteA.reviewCount,
      `A ${baselineA.reviewCount}→${beforeDeleteA.reviewCount}, B ${baselineB.reviewCount}→${beforeDeleteB.reviewCount}`,
    );

    // ── Pending venue visibility ────────────────────────────────────
    const other = await signUpConfirmed(`e2e-other-${stamp}@example.com`, 'Other-pass-123', created);
    const pending = await api('POST', '/venues', adult.token, {
      name: `E2E Pending Venue ${stamp}`,
      venueType: 'cafe',
      lat: 41.01,
      lng: 28.97,
      address: 'E2E Test Sokak 1, İstanbul',
      city: 'İstanbul',
      country: 'TR',
    });
    check('POST /venues → 201 pending', pending.status === 201 && pending.body.status === 'pending', `${pending.status} ${pending.body.status}`);
    created.venueIds.push(pending.body.id);
    const anonById = await api('GET', `/venues/${pending.body.id}`);
    const anonBySlug = await api('GET', `/venues/${pending.body.slug}`);
    check('pending venue: anonymous GET by id/slug → 404', anonById.status === 404 && anonBySlug.status === 404, `${anonById.status}/${anonBySlug.status}`);
    const otherGet = await api('GET', `/venues/${pending.body.id}`, other.token);
    check('pending venue: another user → 404', otherGet.status === 404, `${otherGet.status}`);
    const ownerGet = await api('GET', `/venues/${pending.body.slug}`, adult.token);
    check('pending venue: owner → 200 status=pending', ownerGet.status === 200 && ownerGet.body.status === 'pending', `${ownerGet.status}`);
    const badTokenGet = await api('GET', `/venues/${pending.body.id}`, 'not-a-jwt');
    check('pending venue: invalid token → 401 (not silently anonymous)', badTokenGet.status === 401, `${badTokenGet.status}`);
    const searchPending = await api('GET', `/search?q=${encodeURIComponent(pending.body.name)}&limit=50`);
    const listPending = await api('GET', '/venues?limit=100');
    check(
      'pending venue absent from /search and /venues lists',
      !(searchPending.body.items ?? []).some((v) => v.id === pending.body.id) &&
        !(listPending.body.items ?? []).some((v) => v.id === pending.body.id),
    );
    const pendingReviews = await api('GET', `/venues/${pending.body.id}/reviews`);
    check('pending venue: review list is empty', pendingReviews.status === 200 && pendingReviews.body.total === 0, `${pendingReviews.status}`);
    const publicGet2 = await api('GET', `/venues/${venueA.id}`);
    check('published venue still public for anonymous', publicGet2.status === 200);

    // ── Review photo cleanup ────────────────────────────────────────
    const uploadFor = async (venueId) => {
      const t = await api('POST', '/uploads/review-photo', adult.token, { venueId, contentType: 'image/png' });
      created.storagePaths.push(t.body.path);
      await fetch(t.body.signedUrl, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: PNG });
      return t.body;
    };
    const servedPublicly = async (url) => (await fetch(url)).ok;
    const photoB1 = await uploadFor(venueB.id);
    const photoB2 = await uploadFor(venueB.id);
    check('cleanup test photos are served before edits', (await servedPublicly(photoB1.publicUrl)) && (await servedPublicly(photoB2.publicUrl)));
    const withPhotos = await api('PATCH', `/reviews/${linky.body.id}`, adult.token, { photos: [photoB1.publicUrl, photoB2.publicUrl] });
    check('PATCH photos [b1, b2] → 200', withPhotos.status === 200 && withPhotos.body.photos?.length === 2, `${withPhotos.status}`);
    const dropOne = await api('PATCH', `/reviews/${linky.body.id}`, adult.token, { photos: [photoB1.publicUrl] });
    check(
      'PATCH removing a photo deletes only that object from storage',
      dropOne.status === 200 && (await servedPublicly(photoB1.publicUrl)) && !(await servedPublicly(photoB2.publicUrl)),
      `${dropOne.status}`,
    );
    const delReview = await api('DELETE', `/reviews/${linky.body.id}`, adult.token);
    check(
      'DELETE /reviews/:id → 200 and its remaining photo is removed from storage',
      delReview.status === 200 && !(await servedPublicly(photoB1.publicUrl)),
      `${delReview.status}`,
    );

    // ── Report duplicates and own-review helpful ────────────────────
    created.reportTargetIds.push(clean.body.id);
    const report1 = await api('POST', `/reviews/${clean.body.id}/report`, adult.token, { reason: 'spam' });
    check('first report → 201', report1.status === 201 && report1.body.reported === true, `${report1.status}`);
    const report2 = await api('POST', `/reviews/${clean.body.id}/report`, adult.token, { reason: 'offensive' });
    check('repeat report by same user → 409 already_reported', report2.status === 409 && report2.body.code === 'already_reported', `${report2.status} ${report2.body.code}`);
    const ownHelpful = await api('POST', `/reviews/${clean.body.id}/helpful`, adult.token);
    check('marking own review helpful → 403 own_review', ownHelpful.status === 403 && ownHelpful.body.code === 'own_review', `${ownHelpful.status} ${ownHelpful.body.code}`);

    // ── Account deletion ────────────────────────────────────────────
    const del = await api('DELETE', '/users/me', adult.token);
    check('DELETE /users/me → scheduled + photos + auth user deleted', del.status === 200 && !!del.body.scheduledFor && del.body.authUserDeleted === true && del.body.photosDeleted === true, JSON.stringify(del.body));

    const afterA = await api('GET', `/venues/${venueA.id}/reviews?limit=50`);
    const afterB = await api('GET', `/venues/${venueB.id}/reviews?limit=50`);
    check(
      'deleted user\'s reviews and name are gone from public lists',
      !afterA.body.items.some((r) => r.userId === adult.userId || r.authorName === 'E2E Ebeveyn') &&
        !afterB.body.items.some((r) => r.userId === adult.userId || r.authorName === 'E2E Ebeveyn'),
      `A total=${afterA.body.total}, B total=${afterB.body.total}`,
    );
    const afterDeleteA = await venueStats(venueA);
    const afterDeleteB = await venueStats(venueB);
    check(
      'venue aggregates (detail, categoryRatings, /search) back to the pre-review values',
      JSON.stringify(afterDeleteA) === JSON.stringify(baselineA) &&
        JSON.stringify(afterDeleteB) === JSON.stringify(baselineB),
      `A ${JSON.stringify(afterDeleteA)} | B ${JSON.stringify(afterDeleteB)}`,
    );
    const photoAfter = await fetch(ticket.body.publicUrl);
    const left = await admin.storage.from('review-photos').list(adult.userId);
    check(
      'review photo deleted from storage',
      !photoAfter.ok && !left.error && left.data.length === 0,
      `public URL → ${photoAfter.status}, objects under ${adult.userId}/: ${left.data?.length}`,
    );
    const adultAuth = await admin.auth.admin.getUserById(adult.userId);
    check('Supabase auth user is gone', !!adultAuth.error || !adultAuth.data.user, adultAuth.error?.message);
    const afterMe = await api('GET', '/users/me', adult.token);
    check('GET /users/me after deletion → 404', afterMe.status === 404, `${afterMe.status}`);
    const resync = await api('POST', '/auth/sync', adult.token, { ...policy, birthYear: year - 30 });
    check('POST /auth/sync after deletion → 410 account_deleted', resync.status === 410 && resync.body.code === 'account_deleted', `${resync.status}`);
  } finally {
    // ── Cleanup ─────────────────────────────────────────────────────
    const db = new pg.Client({ connectionString: cfg.databaseUrl });
    await db.connect();
    const ids = [...new Set([...created.profileIds, ...created.authUserIds])];
    // Reports keep no FK to their target (and the reporter FK is SET NULL), so remove them explicitly.
    await db.query('DELETE FROM reports WHERE target_id = ANY($1::uuid[]) OR reporter_id = ANY($2::uuid[])', [
      created.reportTargetIds,
      ids,
    ]);
    // deletion_requests.user_id has no FK since migration 013, so the request rows are removed explicitly.
    await db.query('DELETE FROM deletion_requests WHERE user_id = ANY($1::uuid[])', [ids]);
    const removed = await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids]);
    if (created.venueIds.length) {
      await db.query('DELETE FROM venues WHERE id = ANY($1::uuid[])', [created.venueIds]);
    }
    await db.end();
    if (created.storagePaths.length) {
      await admin.storage.from('review-photos').remove(created.storagePaths);
    }
    for (const id of created.authUserIds) {
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
    for (const id of created.mailIds) {
      await fetch(`${cfg.mailpitUrl}/api/v1/messages`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ IDs: [id] }),
      }).catch(() => undefined);
    }
    console.log(
      `cleanup: ${removed.rowCount} profile row(s) hard-deleted (cascade: reviews, consents), ` +
        `${created.storagePaths.length} storage object(s), ${created.authUserIds.length} auth user(s), ${created.mailIds.length} mail(s)`,
    );
  }

  console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
