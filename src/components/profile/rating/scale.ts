import type { RatingPoint } from '@/lib/profileAnalytics';
import { getCFRatingTier, getLCRatingTier, type RatingTier } from '@/lib/ratingColors';

export type SeriesKey = 'cf' | 'lc';
export type TimeRange = '6m' | '1y' | 'all';

const DAY = 86_400_000;
const IST_OFFSET = 5.5 * 3_600_000;

interface TierStart {
  from: number;
  tier: RatingTier;
}

/** Every rating where a new tier begins, read from the app's own tier function. */
function tierStarts(tierOf: (rating: number) => RatingTier): TierStart[] {
  const starts: TierStart[] = [{ from: 0, tier: tierOf(1) }];
  for (let rating = 100; rating <= 4000; rating += 100) {
    const tier = tierOf(rating);
    if (tier.label !== starts[starts.length - 1].tier.label) starts.push({ from: rating, tier });
  }
  return starts;
}

export const SERIES = {
  cf: { platform: 'Codeforces', short: 'CF', tierOf: getCFRatingTier, tiers: tierStarts(getCFRatingTier) },
  lc: { platform: 'LeetCode', short: 'LC', tierOf: getLCRatingTier, tiers: tierStarts(getLCRatingTier) },
} as const;

export const seriesOf = (point: RatingPoint): SeriesKey => (point.platform === 'LeetCode' ? 'lc' : 'cf');

export const signed = (n: number): string => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

const TIER_HUES: Record<string, string> = {
  '#808080': 'gray',
  '#008000': 'green',
  '#03a89e': 'cyan',
  '#0000ff': 'blue',
  '#aa00aa': 'purple',
  '#ff8c00': 'orange',
  '#ff0000': 'red',
};

/** The official tier colours are too dark for the dark theme, so .profile in globals.css has a step for each theme. */
export const tierColor = (tier: RatingTier): string => `var(--tier-${TIER_HUES[tier.hex] || 'gray'})`;

// ─── What the chart shows ─────────────────────────────────────

/**
 * What a round changed, or null when there was nothing to change. Codeforces counts the first round
 * from 0, which would make it the best gain of everybody and hide all the real ones.
 */
export const realDelta = (point: RatingPoint): number | null => (point.oldRating === 0 ? null : point.delta);

/** The same rounds, with the first one not counted as a gain. */
export const withoutPlacement = (points: RatingPoint[]): RatingPoint[] =>
  points.map((point) => (point.oldRating === 0 ? { ...point, delta: null } : point));

export interface View {
  t0: number;
  t1: number;
  lo: number;
  hi: number;
  /** Width kept free on the right for the names of the lines. */
  right: number;
}

export function pointsInRange(points: RatingPoint[], range: TimeRange): { points: RatingPoint[]; empty: boolean } {
  if (range === 'all' || points.length === 0) return { points, empty: false };
  const cutoff = Date.now() - (range === '6m' ? 183 : 365) * DAY;
  const recent = points.filter((p) => p.timestampMs >= cutoff);
  return recent.length > 0 ? { points: recent, empty: false } : { points, empty: true };
}

/** `goal` is where the next tier starts. It is included when that doesn't squash the line. */
export function viewFor(points: RatingPoint[], right: number, goal?: number | null): View {
  const times = points.map((p) => p.timestampMs);
  const ratings = points.map((p) => p.newRating);
  let [t0, t1] = [Math.min(...times), Math.max(...times)];
  let [lo, hi] = [Math.min(...ratings), Math.max(...ratings)];
  if (t1 - t0 < DAY) {
    t0 -= 20 * DAY;
    t1 += 20 * DAY;
  }
  if (hi - lo < 200) {
    const middle = (hi + lo) / 2;
    lo = Math.max(0, middle - 100);
    hi = lo + 200;
  }
  if (goal && goal > hi && (points.length < 4 || goal - hi <= (hi - lo) * 0.35)) hi = goal;
  return { t0, t1, lo, hi, right };
}

// ─── Pixels ───────────────────────────────────────────────────

const INSET = { left: 14, right: 5, top: 28, bottom: 16 };

export interface Scale {
  width: number;
  height: number;
  x: (timestampMs: number) => number;
  y: (rating: number) => number;
  ratingAt: (y: number) => number;
}

export function makeScale(view: View, width: number, height: number): Scale {
  const innerWidth = Math.max(1, width - INSET.left - INSET.right);
  const innerHeight = height - INSET.top - INSET.bottom;
  const perRating = innerHeight / (view.hi - view.lo);
  return {
    width,
    height,
    x: (t) => INSET.left + ((t - view.t0) / (view.t1 - view.t0)) * innerWidth,
    y: (rating) => height - INSET.bottom - (rating - view.lo) * perRating,
    ratingAt: (y) => view.lo + (height - INSET.bottom - y) / perRating,
  };
}

export interface Coord {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const overlaps = (a: Box, b: Box, gap: number) =>
  a.left < b.left + b.width + gap &&
  b.left < a.left + a.width + gap &&
  a.top < b.top + b.height + gap &&
  b.top < a.top + a.height + gap;

/** Whether a line passes through a box, or closer to it than `gap`. */
function crosses(line: Coord[], box: Box, gap: number): boolean {
  const [x0, x1] = [box.left - gap, box.left + box.width + gap];
  const ys: number[] = [];
  line.forEach((point, i) => {
    if (point.x >= x0 && point.x <= x1) ys.push(point.y);
    const next = line[i + 1];
    if (!next || next.x <= point.x) return;
    [x0, x1].forEach((edge) => {
      if (edge > point.x && edge < next.x) {
        ys.push(point.y + ((edge - point.x) / (next.x - point.x)) * (next.y - point.y));
      }
    });
  });
  return ys.length > 0 && Math.min(...ys) < box.top + box.height + gap && Math.max(...ys) > box.top - gap;
}

/** The first box that stays clear of the line and of the other labels. */
export function firstClear(boxes: Box[], line: Coord[], taken: Box[], gap = 4): Box | undefined {
  return boxes.find((box) => !crosses(line, box, gap) && !taken.some((other) => overlaps(box, other, gap)));
}

// ─── Axes ─────────────────────────────────────────────────────

export interface RatingTick {
  rating: number;
  /** A tier starts here, so the label is stronger than a plain round number. */
  isTier: boolean;
}

/** Tier starts first, then round numbers wherever that leaves a wide gap. Labels never touch. */
export function ratingTicks(scale: Scale, tiers: readonly TierStart[] | null): RatingTick[] {
  const [bottom, top] = [scale.ratingAt(scale.height - 8), scale.ratingAt(10)];
  const ticks: RatingTick[] = [];
  const isFree = (rating: number, gap: number) =>
    ticks.every((tick) => Math.abs(scale.y(tick.rating) - scale.y(rating)) >= gap);

  tiers?.forEach(({ from }) => {
    if (from > 0 && from >= bottom && from <= top && isFree(from, 17)) ticks.push({ rating: from, isTier: true });
  });

  const room = Math.max(34, scale.height / 9);
  const step = [50, 100, 200, 500, 1000].find((s) => scale.y(0) - scale.y(s) >= room) ?? 2000;
  for (let rating = Math.max(0, Math.ceil(bottom / step) * step); rating <= top; rating += step) {
    if (isFree(rating, 30)) ticks.push({ rating, isTier: false });
  }
  return ticks;
}

export interface TierBand {
  label: string;
  from: number;
  color: string;
  top: number;
  height: number;
}

export function tierBands(scale: Scale, tiers: readonly TierStart[]): TierBand[] {
  return tiers
    .map(({ from, tier }, i) => {
      const next = tiers[i + 1];
      const top = next ? Math.max(0, scale.y(next.from)) : 0;
      const bottom = from > 0 ? Math.min(scale.height, scale.y(from)) : scale.height;
      return { label: tier.label, from, color: tierColor(tier), top, height: bottom - top };
    })
    .filter((band) => band.height > 0.5);
}

/** The line's colour from top to bottom: hard changes at each tier start, softened over a few pixels. */
export function tierStops(scale: Scale, tiers: readonly TierStart[]): { offset: number; color: string }[] {
  return tierBands(scale, tiers)
    .reverse()
    .flatMap(({ top, height, color }) => {
      // A tier that is only just in sight is thinner than its two soft edges
      const edge = Math.min(3, height / 2);
      return [top + edge, top + height - edge].map((y) => ({ offset: Math.min(1, Math.max(0, y / scale.height)), color }));
    });
}

export interface TimeTick {
  timestampMs: number;
  label: string;
}

/** Starts of months, as far apart as the width needs. Short spans get days instead. */
export function timeTicks(view: View, width: number): TimeTick[] {
  const span = view.t1 - view.t0;
  const minGap = (64 / width) * span;

  if (span < 75 * DAY) {
    const step = [7, 14, 21, 28].find((days) => days * DAY >= minGap) ?? 28;
    const ticks: TimeTick[] = [];
    for (let t = view.t0 + (span % (step * DAY)) / 2; t <= view.t1; t += step * DAY) {
      const label = new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
      ticks.push({ timestampMs: t, label });
    }
    return ticks;
  }

  const step = [1, 2, 3, 6, 12, 24, 36].find((months) => months * 30.4 * DAY >= minGap) ?? 60;
  const first = new Date(view.t0 + IST_OFFSET);
  const start = Math.ceil((first.getUTCFullYear() * 12 + first.getUTCMonth() + 1) / step) * step;
  const ticks: TimeTick[] = [];
  for (let month = start; ; month += step) {
    const timestampMs = Date.UTC(Math.floor(month / 12), month % 12, 1) - IST_OFFSET;
    if (timestampMs > view.t1) break;
    const date = new Date(timestampMs + IST_OFFSET);
    const name = date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    const showYear = ticks.length === 0 || date.getUTCMonth() === 0;
    ticks.push({ timestampMs, label: showYear ? `${name} ’${String(date.getUTCFullYear()).slice(2)}` : name });
  }
  return ticks;
}
