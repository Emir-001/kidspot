import type { CategoryRatings, Review } from './types';

export function averageOf(values: (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

export function categoryRatingsFromReviews(reviews: Review[]): CategoryRatings {
  return {
    cleanliness: averageOf(reviews.map((r) => r.cleanlinessRating)),
    fun: averageOf(reviews.map((r) => r.funRating)),
    safety: averageOf(reviews.map((r) => r.safetyRating)),
  };
}

export function hasAnyCategoryRating(ratings: CategoryRatings | null): ratings is CategoryRatings {
  return ratings !== null && (ratings.cleanliness !== null || ratings.fun !== null || ratings.safety !== null);
}

/** API category ratings when present, otherwise averages computed from the loaded reviews. */
export function resolveCategoryRatings(fromApi: CategoryRatings | null, reviews: Review[]): CategoryRatings {
  return hasAnyCategoryRating(fromApi) ? fromApi : categoryRatingsFromReviews(reviews);
}
