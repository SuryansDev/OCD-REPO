import { mergeContestHistory, type RatingPoint } from '@/lib/profileAnalytics';
import type { RatingTier } from '@/lib/ratingColors';
import { SERIES, seriesOf, tierColor } from '../rating/scale';

export const SERIES_COLOR: Record<RatingPoint['platform'], string> = {
  Codeforces: 'var(--series-cf)',
  LeetCode: 'var(--series-lc)',
};

export const tierOf = (c: RatingPoint): RatingTier => SERIES[seriesOf(c)].tierOf(c.newRating);

export const ratingColor = (c: RatingPoint): string => tierColor(tierOf(c));

export const deltaColor = (delta: number): string | undefined =>
  delta === 0 ? undefined : delta > 0 ? 'var(--delta-up)' : 'var(--delta-down)';

export const rankText = (c: RatingPoint): string => (c.rank ? `#${c.rank.toLocaleString()}` : '—');

export const solvedText = (c: RatingPoint): string =>
  c.problemsSolved !== undefined && c.problemsSolved !== null
    ? `${c.problemsSolved}${c.totalProblems ? `/${c.totalProblems}` : ''}`
    : '—';

/** The latest round of each platform is always in, then the next newest ones up to `max`. Newest first. */
export function recentRounds(history: RatingPoint[], latest: Array<RatingPoint | null>, max: number): RatingPoint[] {
  const always = latest.filter((c): c is RatingPoint => c !== null);
  const others = history.filter((c) => !always.some((a) => a.id === c.id));
  return mergeContestHistory(always, others.slice(0, Math.max(0, max - always.length)));
}
