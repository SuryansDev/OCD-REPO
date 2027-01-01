import type { ProfileAnalyticsPayload } from '@/lib/profileAnalytics';
import type { RatingTier } from '@/lib/ratingColors';
import { SERIES, type SeriesKey } from '../rating/scale';

/** Live ratings, or the last ones the daily sync saved when a platform is not answering. */
export function getRatings(analytics: ProfileAnalyticsPayload | null) {
  const saved = analytics?.statsSnapshot;
  return {
    cfRating: analytics?.codeforces.rating ?? saved?.cf_rating ?? null,
    lcRating: analytics?.leetcode.contestRating ?? (saved?.lc_rating ? Math.round(saved.lc_rating) : null),
  };
}

export interface TierProgress {
  tier: RatingTier;
  /** null at the top tier */
  next: RatingTier | null;
  from: number;
  to: number | null;
  /** Points left to the next tier */
  toGo: number;
  /** 0 to 100 through the current tier */
  percent: number;
}

/** Where a rating sits between the start of its tier and the start of the next one. */
export function tierProgress(rating: number, series: SeriesKey): TierProgress {
  const { tiers } = SERIES[series];
  let at = 0;
  while (at + 1 < tiers.length && rating >= tiers[at + 1].from) at++;
  const { from, tier } = tiers[at];
  const next = tiers[at + 1];
  if (!next) return { tier, next: null, from, to: null, toGo: 0, percent: 100 };
  return {
    tier,
    next: next.tier,
    from,
    to: next.from,
    toGo: next.from - rating,
    // Not rounded up: a full bar is the next tier
    percent: Math.floor(((rating - from) / (next.from - from)) * 100),
  };
}
