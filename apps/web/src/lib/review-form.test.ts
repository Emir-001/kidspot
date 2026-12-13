import { describe, expect, it } from 'vitest';
import { getDictionary } from '@/i18n';
import {
  buildReviewBody,
  checkPhotoFile,
  MAX_COMMENT_LENGTH,
  MAX_PHOTO_BYTES,
  selectPhotos,
  validateReview,
  type ReviewFormValues,
} from './review-form';

const TODAY = '2026-11-17';
const VALID: ReviewFormValues = {
  overallRating: 4,
  categories: { cleanliness: 5, fun: 0, safety: 3 },
  comment: 'Temiz ve güvenli bir oyun alanı, çocuklar bayıldı.',
  visitDate: '2026-11-10',
};

describe('validateReview', () => {
  it('passes a complete review', () => {
    expect(validateReview(VALID, TODAY)).toEqual({});
  });

  it('requires an overall rating between 1 and 5', () => {
    expect(validateReview({ ...VALID, overallRating: 0 }, TODAY)).toEqual({ overallRating: 'ratingRequired' });
    expect(validateReview({ ...VALID, overallRating: 6 }, TODAY)).toEqual({ overallRating: 'ratingRequired' });
  });

  it('requires a comment of at least 20 characters (trimmed)', () => {
    expect(validateReview({ ...VALID, comment: '   ' }, TODAY).comment).toBe('commentRequired');
    expect(validateReview({ ...VALID, comment: 'Kısa bir yorum.' }, TODAY).comment).toBe('commentTooShort');
    expect(validateReview({ ...VALID, comment: `  ${'a'.repeat(19)}  ` }, TODAY).comment).toBe('commentTooShort');
    expect(validateReview({ ...VALID, comment: 'a'.repeat(20) }, TODAY).comment).toBeUndefined();
  });

  it('caps the comment at the API limit (4000 characters, trimmed)', () => {
    expect(MAX_COMMENT_LENGTH).toBe(4000);
    expect(validateReview({ ...VALID, comment: 'a'.repeat(4000) }, TODAY).comment).toBeUndefined();
    expect(validateReview({ ...VALID, comment: ` ${'a'.repeat(4000)} ` }, TODAY).comment).toBeUndefined();
    expect(validateReview({ ...VALID, comment: 'a'.repeat(4001) }, TODAY).comment).toBe('commentTooLong');
  });

  it('shows the same limit in the counter and the error message', () => {
    const tr = getDictionary('tr').reviewForm;
    const en = getDictionary('en').reviewForm;
    expect(tr.commentCount(12, 20, MAX_COMMENT_LENGTH)).toBe('12 / 4000 karakter · en az 20');
    expect(tr.commentCount(120, 20, MAX_COMMENT_LENGTH)).toBe('120 / 4000 karakter');
    expect(en.commentCount(120, 20, MAX_COMMENT_LENGTH)).toBe('120 / 4000 characters');
    expect(tr.errors.commentTooLong).toContain('4000');
    expect(en.errors.commentTooLong).toContain('4000');
  });

  it('accepts no visit date but rejects future or malformed ones', () => {
    expect(validateReview({ ...VALID, visitDate: '' }, TODAY)).toEqual({});
    expect(validateReview({ ...VALID, visitDate: TODAY }, TODAY)).toEqual({});
    expect(validateReview({ ...VALID, visitDate: '2026-11-18' }, TODAY).visitDate).toBe('visitDateFuture');
    expect(validateReview({ ...VALID, visitDate: '17.11.2026' }, TODAY).visitDate).toBe('visitDateInvalid');
  });
});

describe('buildReviewBody', () => {
  it('sends only the chosen category ratings', () => {
    expect(buildReviewBody(VALID, ['https://cdn.example/a.jpg'])).toEqual({
      overallRating: 4,
      cleanlinessRating: 5,
      safetyRating: 3,
      comment: VALID.comment,
      visitDate: '2026-11-10',
      photos: ['https://cdn.example/a.jpg'],
    });
  });
});

const file = (type: string, size: number) => ({ type, size });

describe('checkPhotoFile', () => {
  it('accepts JPEG, PNG and WebP up to 5 MB', () => {
    expect(checkPhotoFile(file('image/jpeg', 1000))).toBeNull();
    expect(checkPhotoFile(file('image/png', MAX_PHOTO_BYTES))).toBeNull();
    expect(checkPhotoFile(file('image/webp', 1))).toBeNull();
  });

  it('rejects other types', () => {
    expect(checkPhotoFile(file('image/gif', 1000))).toBe('photoType');
    expect(checkPhotoFile(file('image/heic', 1000))).toBe('photoType');
    expect(checkPhotoFile(file('application/pdf', 1000))).toBe('photoType');
    expect(checkPhotoFile(file('', 1000))).toBe('photoType');
  });

  it('rejects empty or too large files', () => {
    expect(checkPhotoFile(file('image/jpeg', MAX_PHOTO_BYTES + 1))).toBe('photoSize');
    expect(checkPhotoFile(file('image/jpeg', 0))).toBe('photoSize');
  });
});

describe('selectPhotos', () => {
  it('keeps at most 4 photos in total', () => {
    const picked = [1, 2, 3].map(() => file('image/jpeg', 100));
    const { accepted, error } = selectPhotos(picked, 2);
    expect(accepted).toHaveLength(2);
    expect(error).toBe('photoCount');
  });

  it('skips invalid files and reports the first problem', () => {
    const { accepted, error } = selectPhotos([file('image/gif', 100), file('image/png', 100)], 0);
    expect(accepted).toEqual([file('image/png', 100)]);
    expect(error).toBe('photoType');
  });

  it('reports no error when everything fits', () => {
    expect(selectPhotos([file('image/png', 100)], 3)).toEqual({ accepted: [file('image/png', 100)], error: null });
  });
});
