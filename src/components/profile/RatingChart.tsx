'use client';

import { useEffect, useMemo, useState } from 'react';
import SegmentedControl from '@/components/motion/SegmentedControl';
import PlatformLogo from '@/components/PlatformLogo';
import {
  computeRatingSeriesStats,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
  type RatingPoint,
} from '@/lib/profileAnalytics';
import { ArrowUpRight, LineChart } from 'lucide-react';
import RatingPlot from './rating/RatingPlot';
import RatingSummary from './rating/RatingSummary';
import { SERIES, pointsInRange, realDelta, withoutPlacement, type SeriesKey, type TimeRange } from './rating/scale';
import PanelHeader from './ui/PanelHeader';

interface RatingChartProps {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
  canEdit?: boolean;
  onJumpToSettings?: () => void;
  compact?: boolean;
}

type Mode = SeriesKey | 'both';

const RANGES = [
  { key: '6m', label: '6M', ariaLabel: '6M, last 6 months' },
  { key: '1y', label: '1Y', ariaLabel: '1Y, last year' },
  { key: 'all', label: 'All', ariaLabel: 'All time' },
] as const;

const byDate = (points: RatingPoint[] | undefined) =>
  [...(points || [])].sort((a, b) => a.timestampMs - b.timestampMs);

export default function RatingChart({
  codeforces,
  leetcode,
  canEdit = false,
  onJumpToSettings,
  compact = false,
}: RatingChartProps) {
  const history = useMemo(
    () => ({ cf: byDate(codeforces.ratingHistory), lc: byDate(leetcode.ratingHistory) }),
    [codeforces.ratingHistory, leetcode.ratingHistory]
  );
  const hasCF = history.cf.length > 0;
  const hasLC = history.lc.length > 0;

  const [chosenMode, setMode] = useState<Mode>('cf');
  const [range, setRange] = useState<TimeRange>('all');

  // Falls back to the platform that has rounds when the chosen one has none
  const mode: Mode = hasCF && hasLC ? chosenMode : hasCF ? 'cf' : 'lc';

  const { visible, stats, nothingInRange } = useMemo(() => {
    const cf = pointsInRange(history.cf, range);
    const lc = pointsInRange(history.lc, range);
    // Two lines share one time axis, so when one needs its full history the other gets it too
    const points =
      mode === 'both' && (cf.empty || lc.empty) ? history : { cf: cf.points, lc: lc.points };
    return {
      visible: points,
      stats: { cf: computeRatingSeriesStats(withoutPlacement(points.cf)), lc: computeRatingSeriesStats(points.lc) },
      nothingInRange: { cf: cf.empty, lc: lc.empty },
    };
  }, [history, range, mode]);
  const shown = useMemo<SeriesKey[]>(() => (mode === 'both' ? ['cf', 'lc'] : [mode]), [mode]);

  const rounds = useMemo(
    () => shown.flatMap((s) => visible[s]).sort((a, b) => a.timestampMs - b.timestampMs),
    [shown, visible]
  );
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => setPick(null), [rounds]);
  // The effect runs one render late, when the index may not exist any more
  const picked = pick !== null && pick < rounds.length ? pick : null;

  const modes = useMemo(() => {
    const option = (key: SeriesKey, other: boolean) => ({
      key: key as Mode,
      disabled: history[key].length === 0 && other,
      label: (
        <>
          <PlatformLogo platform={SERIES[key].platform} className="w-3.5 h-3.5" />
          {SERIES[key].short}
          {history[key].length > 0 && <span className="font-normal tabular-nums">{history[key].length}</span>}
        </>
      ),
    });
    return [
      option('cf', hasLC),
      option('lc', hasCF),
      ...(hasCF && hasLC ? [{ key: 'both' as Mode, label: 'Compare' }] : []),
    ];
  }, [history, hasCF, hasLC]);

  if (!hasCF && !hasLC) {
    return (
      <section className="panel p-4 sm:p-5 h-full flex flex-col">
        <PanelHeader title="Rating history" />
        <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
          <LineChart aria-hidden="true" className="w-5 h-5 text-brand-500 dark:text-brand-400" />
          <p className="mt-3 text-sm font-semibold text-surface-900 dark:text-white">No rated contest history available yet</p>
          <p className="mt-1 max-w-sm text-[13px] leading-5 text-surface-500 dark:text-surface-400">
            {!codeforces.connected && !leetcode.connected
              ? 'Link a Codeforces or LeetCode handle in Personal Info to plot your contest rating curve.'
              : 'Participate in rated Codeforces or LeetCode rounds (with a public LeetCode profile) to see your rating progression here.'}
          </p>
          {canEdit && onJumpToSettings && (
            <button type="button" onClick={onJumpToSettings} className="btn-primary mt-4 h-10 sm:h-8 !px-3 !py-0 !rounded-lg !text-[13px] !shadow-none">
              Configure Handles <ArrowUpRight aria-hidden="true" className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>
    );
  }

  const missing = shown.filter((s) => nothingInRange[s]).map((s) => SERIES[s].platform);
  const hasBars = rounds.some((p) => realDelta(p));

  return (
    <section className="panel p-4 sm:p-5 h-full flex flex-col">
      <div className="flex flex-wrap items-center sm:items-start gap-x-2 gap-y-3">
        <PanelHeader title="Rating history" className="mr-auto" />
        {/* On phones the platforms get their own row. Elsewhere the title sets the height, as in the other panels. */}
        <div className="order-last w-full sm:order-none sm:w-auto sm:-my-[5px]">
          <SegmentedControl items={modes} value={mode} onChange={setMode} ariaLabel="Platform" size="card" />
        </div>
        <div className="sm:-my-[5px]">
          <SegmentedControl items={RANGES} value={range} onChange={setRange} ariaLabel="Time range" size="card" />
        </div>
      </div>

      <div className="mt-4 mb-3">
        <RatingSummary
          shown={shown}
          visible={visible}
          stats={stats}
          rounds={rounds}
          picked={picked}
          notice={
            missing.length > 0
              ? `No ${missing.join(' or ')} contests fell in that timeframe — showing full rating history.`
              : null
          }
        />
      </div>

      <RatingPlot
        history={history}
        visible={visible}
        shown={shown}
        rounds={rounds}
        picked={picked}
        onPick={setPick}
        compact={compact}
      />

      <p className="mt-3 flex justify-between gap-4 text-xs leading-4 text-surface-500 dark:text-surface-400">
        {hasBars && (
          <span>
            Bars show <span className="hidden sm:inline">{mode === 'both' ? 'each platform’s' : 'the'} </span>rating change
            <span className="hidden sm:inline"> per round</span>
          </span>
        )}
        {shown.every((s) => history[s].length === 1) ? (
          <span>The line starts with the second rated round</span>
        ) : (
          <span>
            <span className="hidden sm:inline">Hover, drag or use the arrow keys</span>
            <span className="sm:hidden">Drag</span> to inspect rounds
          </span>
        )}
      </p>
    </section>
  );
}
