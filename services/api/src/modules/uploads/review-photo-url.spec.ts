import {
  isAllowedReviewPhotoUrl,
  reviewPhotoPath,
  reviewPhotoPublicUrl,
} from './review-photo-url';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const USER = '11111111-2222-4333-8444-555555555555';
const VENUE = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const OTHER = '99999999-8888-4777-8666-555555555555';
const OBJ = '0c9f4a7e-1b2d-4e3f-9a8b-7c6d5e4f3a2b';
const opts = { supabaseUrl: SUPABASE_URL, userId: USER, venueId: VENUE };
const base = `${SUPABASE_URL}/storage/v1/object/public/review-photos`;

describe('review photo URL whitelist', () => {
  it('API tarafından üretilen yol ve public URL kabul edilir', () => {
    const path = reviewPhotoPath(USER, VENUE, 'image/png');
    expect(path).toMatch(new RegExp(`^${USER}/${VENUE}/[0-9a-f-]{36}\.png$`));
    expect(isAllowedReviewPhotoUrl(reviewPhotoPublicUrl(SUPABASE_URL, path), opts)).toBe(true);
  });

  it('SUPABASE_URL sonundaki / fark etmez', () => {
    const url = `${base}/${USER}/${VENUE}/${OBJ}.webp`;
    expect(isAllowedReviewPhotoUrl(url, { ...opts, supabaseUrl: `${SUPABASE_URL}/` })).toBe(true);
  });

  it.each([
    ['başka host', `https://evil.example/storage/v1/object/public/review-photos/${USER}/${VENUE}/${OBJ}.png`],
    ['host öneki hilesi', `${SUPABASE_URL}.evil.example/storage/v1/object/public/review-photos/${USER}/${VENUE}/${OBJ}.png`],
    ['başka bucket', `${SUPABASE_URL}/storage/v1/object/public/avatars/${USER}/${VENUE}/${OBJ}.png`],
    ['imzalı (private) yol', `${SUPABASE_URL}/storage/v1/object/sign/review-photos/${USER}/${VENUE}/${OBJ}.png`],
    ['başka kullanıcının klasörü', `${base}/${OTHER}/${VENUE}/${OBJ}.png`],
    ['başka mekan', `${base}/${USER}/${OTHER}/${OBJ}.png`],
    ['path traversal', `${base}/${USER}/${VENUE}/../${OBJ}.png`],
    ['query string', `${base}/${USER}/${VENUE}/${OBJ}.png?download=1`],
    ['izin verilmeyen uzantı', `${base}/${USER}/${VENUE}/${OBJ}.gif`],
    ['rastgele dosya adı', `${base}/${USER}/${VENUE}/kedi.png`],
  ])('reddedilir: %s', (_label, url) => {
    expect(isAllowedReviewPhotoUrl(url, opts)).toBe(false);
  });
});
