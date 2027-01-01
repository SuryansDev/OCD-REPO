'use client';

import type { ReactNode } from 'react';
import { Info, TrendingDown, TrendingUp } from 'lucide-react';
import CountUp from '@/components/motion/CountUp';
import PlatformLogo from '@/components/PlatformLogo';
import { formatShortDateLabel, type RatingPoint, type RatingSeriesStats } from '@/lib/profileAnalytics';
import { deltaColor } from '../contests/format';
import styles from './rating.module.css';
import { SERIES, seriesOf, signed, tierColor, type SeriesKey } from './scale';

const MUTED = 'text-surface-500 dark:text-surface-400';
const INK = 'text-surface-900 dark:text-white';

function Change({ delta, plain, children }: { delta: number | null; plain?: boolean; children?: ReactNode }) {
  if (delta === null) return null;
  const Icon = delta > 0 ? TrendingUp : TrendingDown;
  const color = deltaColor(delta);
  return (
    <span className={`inline-flex items-baseline gap-1 text-[13px] whitespace-nowrap ${MUTED}`}>
      {!plain && delta !== 0 && <Icon aria-hidden="true" className="w-3.5 h-3.5 self-center" style={{ color }} />}
      <span className="font-semibold tabular-nums" style={{ color }}>
        {signed(delta)}
      </span>
      {children}
    </span>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="stat-label whitespace-nowrap">{label}</dt>
      <dd className={`mt-1 text-sm font-semibold leading-5 tabular-nums ${INK} ${styles.small}`}>{children}</dd>
    </div>
  );
}

/** The contest behind the numbers above it. Keeps its height, so nothing moves while scrubbing. */
function RoundLine({ point, notice }: { point: RatingPoint; notice: string | null }) {
  const solved = point.problemsSolved ?? null;
  return (
    <div className="mt-3 pt-3 border-t border-surface-200/80 dark:border-surface-800 min-h-[53px] sm:min-h-[33px] text-[13px] leading-5">
      {notice ? (
        <p className={`flex gap-2 ${MUTED}`}>
          <Info aria-hidden="true" className="hidden sm:block w-4 h-4 mt-0.5 shrink-0" />
          {notice}
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row sm:gap-6 sm:justify-between">
          <p className="flex items-center gap-2 min-w-0">
            <PlatformLogo platform={point.platform} className="w-3.5 h-3.5" />
            <span className="truncate font-medium text-surface-700 dark:text-surface-200">{point.contestName}</span>
          </p>
          <p className={`flex gap-4 shrink-0 whitespace-nowrap tabular-nums ${MUTED}`}>
            <span className="min-w-[5.25rem] sm:text-right">{formatShortDateLabel(point.dateISO)}</span>
            <span className="min-w-[5.25rem] sm:text-right">
              Rank <span className={`font-medium ${INK}`}>{point.rank ? `#${point.rank.toLocaleString()}` : '—'}</span>
            </span>
            {solved !== null && (
              <span>
                Solved{' '}
                <span className={`font-medium ${INK}`}>
                  {solved}
                  {point.totalProblems ? `/${point.totalProblems}` : ''}
                </span>
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

interface RatingSummaryProps {
  shown: SeriesKey[];
  visible: Record<SeriesKey, RatingPoint[]>;
  stats: Record<SeriesKey, RatingSeriesStats>;
  /** All rounds on screen, oldest first, and the one being inspected. */
  rounds: RatingPoint[];
  picked: number | null;
  notice: string | null;
}

/** The latest round, or the one under the pointer. */
export default function RatingSummary({ shown, visible, stats, rounds, picked, notice }: RatingSummaryProps) {
  const inspected = picked === null ? null : rounds[picked];
  const round = inspected ?? rounds[rounds.length - 1];
  // Counts up when it arrives, but keeps up with the pointer
  const countMs = inspected ? 120 : 600;

  /** Where a platform stood at the inspected moment. */
  const standing = (s: SeriesKey): RatingPoint | undefined => {
    if (!inspected) return visible[s][visible[s].length - 1];
    if (seriesOf(inspected) === s) return inspected;
    return visible[s].filter((p) => p.timestampMs <= inspected.timestampMs).pop();
  };

  let figures: ReactNode;
  if (shown.length > 1) {
    figures = (
      <dl className="grid grid-cols-2 gap-x-6">
        {shown.map((s) => {
          const point = standing(s);
          return (
            <div key={s} className="min-w-0 sm:h-[52px]">
              <dt className="stat-label flex items-center gap-2">
                <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: `var(--series-${s})` }} />
                {SERIES[s].platform}
              </dt>
              <dd className={`mt-1 flex flex-wrap sm:flex-nowrap items-baseline gap-x-3 text-[13px] leading-5 whitespace-nowrap ${MUTED}`}>
                <span className="stat-value">{point ? <CountUp value={point.newRating} durationMs={countMs} /> : '—'}</span>
                <span className="order-1 w-full sm:order-none sm:w-auto sm:-ml-1 truncate">
                  {point ? SERIES[s].tierOf(point.newRating).label : 'No rounds yet'}
                </span>
                <Change delta={point?.delta ?? null} plain />
                <span className="order-1 sm:order-none">
                  Peak <span className={`font-semibold tabular-nums ${INK}`}>{stats[s].peakRating ?? '—'}</span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    );
  } else {
    const { peakRating, bestRank, bestGain, count } = stats[shown[0]];
    const tier = SERIES[shown[0]].tierOf(round.newRating);
    figures = (
      <dl className={styles.figures}>
        <div className={`min-w-0 ${styles.lead}`}>
          <dt className="stat-label tabular-nums">
            {inspected ? `Round ${(picked ?? 0) + 1} of ${rounds.length}` : 'Current rating'}
          </dt>
          <dd className="mt-1 flex items-baseline gap-2.5">
            <span className="stat-value-lg">
              {round.newRating ? <CountUp value={round.newRating} durationMs={countMs} /> : 'Unrated'}
            </span>
            {round.newRating > 0 && (
              <span className="truncate text-sm font-semibold transition-colors duration-150" style={{ color: tierColor(tier) }}>
                {tier.label}
              </span>
            )}
            <Change delta={round.delta}>{inspected ? 'this round' : 'last round'}</Change>
          </dd>
        </div>
        <Figure label="Peak">{peakRating ?? '—'}</Figure>
        <Figure label="Best rank">{bestRank ? `#${bestRank.toLocaleString()}` : '—'}</Figure>
        <Figure label="Best surge">{bestGain !== null ? signed(bestGain) : '—'}</Figure>
        <Figure label={count === 1 ? 'Round' : 'Rounds'}>{count}</Figure>
      </dl>
    );
  }

  return (
    <div className={styles.summary}>
      {figures}
      <RoundLine point={round} notice={inspected ? null : notice} />
    </div>
  );
}
