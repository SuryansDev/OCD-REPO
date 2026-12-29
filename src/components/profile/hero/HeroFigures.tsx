import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Flame, ListChecks, Sigma } from 'lucide-react';
import CountUp from '@/components/motion/CountUp';
import PlatformLogo from '@/components/PlatformLogo';
import { stepDateString } from '@/lib/dateUtils';
import {
  formatShortDateLabel,
  getProfileTodayIST,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
  type ProfileAnalyticsPayload,
  type RatingPoint,
} from '@/lib/profileAnalytics';
import { getCFRatingTier, getLCRatingTier, type RatingTier } from '@/lib/ratingColors';
import { KEPT_BY, type KeptBy } from '@/lib/streaks';
import styles from '../profilePage.module.css';
import { tierColor } from '../rating/scale';
import Sparkline from '../ui/Sparkline';
import { getRatings } from '../ui/tier';

const STREAK_DAYS = 14;
const ROUNDS = 12;

const plural = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : `${one}s`}`;

interface FigureProps {
  label: string;
  icon: ReactNode;
  state: 'loading' | 'failed' | 'ready';
  rank?: number | null;
  rankOf?: number;
  /** A small drawing of the same number, on its right. */
  visual?: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
  className?: string;
}

function Figure({ label, icon, state, rank, rankOf, visual, note, children, className = '' }: FigureProps) {
  return (
    <div className={`min-w-0 px-4 sm:px-5 lg:px-4 xl:px-5 py-3.5 -ml-px -mt-px border-l border-t border-[color:var(--hairline)] ${className}`}>
      <dt className="flex items-center gap-2 h-5 stat-label">
        <span aria-hidden="true" className="flex shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
        {rank ? (
          <span
            className={`${styles.settle} ml-auto shrink-0 inline-flex items-center h-5 px-1.5 rounded-md font-medium tabular-nums ${
              rank <= 3
                ? 'bg-amber-400/20 text-amber-800 dark:text-amber-300'
                : 'bg-surface-100 text-surface-600 dark:bg-white/[0.07] dark:text-surface-300'
            }`}
            title={rankOf ? `Rank ${rank} of ${rankOf} on the leaderboard` : `Rank ${rank} on the leaderboard`}
          >
            <span className="sr-only">, rank </span>#{rank}
          </span>
        ) : null}
      </dt>
      {state === 'loading' ? (
        <dd aria-hidden="true">
          <span className="flex items-center h-8 mt-1"><span className="skeleton !rounded-md h-5 w-16" /></span>
          <span className="flex items-center h-4 mt-0.5"><span className="skeleton !rounded-md h-2.5 w-28 max-w-full" /></span>
        </dd>
      ) : (
        <>
          <dd className="flex items-end justify-between gap-3 h-8 mt-1">
            <span className="shrink-0 text-2xl font-semibold leading-8 tracking-[-0.025em] tabular-nums text-surface-900 dark:text-white">
              {state === 'failed' ? <Quiet>—</Quiet> : children}
            </span>
            {state === 'ready' && visual}
          </dd>
          <dd className={`${styles.settle} stat-note mt-0.5 min-h-4`}>{state === 'failed' ? 'Could not load' : note}</dd>
        </>
      )}
    </div>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => (
  <span className="text-base font-medium tracking-normal text-surface-500 dark:text-surface-400">{children}</span>
);

const TierName = ({ tier }: { tier: RatingTier }) => (
  <span className="font-medium" style={{ color: tierColor(tier) }}>{tier.label}</span>
);

/** One bar per day. Days without a task keep a flat mark, blue when the streak was kept, and today stays hollow until something is done. */
function DayBars({ counts, kept }: { counts: Record<string, number>; kept: Record<string, KeptBy> }) {
  const days = useMemo(() => {
    const today = getProfileTodayIST();
    return Array.from({ length: STREAK_DAYS }, (_, i) => {
      const date = stepDateString(today, i - STREAK_DAYS + 1);
      return { date, count: counts[date] || 0, keptBy: kept[date] };
    });
  }, [counts, kept]);
  const most = Math.max(1, ...days.map((day) => day.count));
  const active = days.filter((day) => day.count > 0).length;

  return (
    <span role="img" aria-label={`Tasks done on ${active} of the last ${STREAK_DAYS} days`} className="flex items-end gap-0.5 h-[22px] mb-[7px]">
      {days.map(({ date, count, keptBy }, i) => (
        <span key={date} title={`${formatShortDateLabel(date)}: ${count ? plural(count, 'task') : keptBy ? KEPT_BY[keptBy] : 'no tasks'}`} className="flex items-end h-full w-2 sm:w-1">
          <span
            className={`grow-y w-full rounded-[1px] ${count ? 'bg-orange-500 dark:bg-orange-400' : keptBy ? 'bg-sky-500 dark:bg-sky-400' : 'bg-surface-300 dark:bg-surface-700'}`}
            style={{ height: count ? `${30 + (count / most) * 70}%` : keptBy ? 6 : 2, '--i': i / 2 } as CSSProperties}
          />
        </span>
      ))}
    </span>
  );
}

function TickBar({ percent }: { percent: number }) {
  return (
    <span aria-hidden="true" className={`relative block w-[42px] sm:w-[78px] h-4 mb-[7px] ${styles.ticks}`}>
      <span className="absolute inset-0 bg-surface-200 dark:bg-surface-700" />
      <span className="grow-x absolute inset-y-0 left-0 bg-emerald-500 dark:bg-emerald-400" style={{ width: `${percent}%` }} />
    </span>
  );
}

function SplitBar({ cf, lc }: { cf: number; lc: number }) {
  if (cf + lc === 0) return null;
  return (
    <span aria-hidden="true" className="grow-x flex gap-0.5 flex-1 max-w-[78px] h-1.5 mb-3 rounded-full overflow-hidden">
      {cf > 0 && <span style={{ flexGrow: cf, backgroundColor: 'var(--series-cf)' }} />}
      {lc > 0 && <span style={{ flexGrow: lc, backgroundColor: 'var(--series-lc)' }} />}
    </span>
  );
}

/** Says whose colour is whose in the bar above it. */
const SolvedKey = ({ cf, lc }: { cf: number; lc: number }) => (
  <span className="flex flex-wrap gap-x-3">
    {([['Codeforces', 'CF', cf, 'var(--series-cf)'], ['LeetCode', 'LC', lc, 'var(--series-lc)']] as const).map(([name, short, count, color]) => (
      <span key={name} className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
        <span>
          <abbr title={name} className="no-underline">{short}</abbr> {count.toLocaleString('en-IN')}
        </span>
      </span>
    ))}
  </span>
);

const Trend = ({ history, color }: { history: RatingPoint[]; color: string }) => (
  <Sparkline values={history.slice(-ROUNDS).map((round) => round.newRating)} color={color} className="flex-1 max-w-[78px] h-[22px] mb-[7px] mr-[3px]" />
);

function withoutRating({ connected, status }: CodeforcesAnalytics | LeetCodeAnalytics): string {
  if (!connected) return 'Not connected';
  return status === 'ok' ? 'No rated contests yet' : 'Rating not available';
}

interface HeroFiguresProps {
  analytics: ProfileAnalyticsPayload | null;
  state: FigureProps['state'];
}

export default function HeroFigures({ analytics, state }: HeroFiguresProps) {
  const { cfRating, lcRating } = getRatings(analytics);
  const { ranks, tasks, codeforces: cf, leetcode: lc } = analytics || {};
  const shared = { state, rankOf: ranks?.totalParticipants } as const;

  return (
    <dl className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-5 overflow-hidden rounded-b-2xl border-t border-[color:var(--hairline)]">
      <Figure
        {...shared}
        className="col-span-2 lg:col-span-1"
        label="Streak"
        icon={<Flame className="w-4 h-4 text-orange-500 dark:text-orange-400" strokeWidth={1.75} />}
        rank={ranks?.streakRank}
        visual={tasks && <DayBars counts={tasks.dailyTaskCounts} kept={tasks.keptDays} />}
        note={tasks && (tasks.maxStreak + tasks.activeTaskDays > 0 ? `Best ${tasks.maxStreak}, active on ${plural(tasks.activeTaskDays, 'day')}` : 'No active days yet')}
      >
        {tasks && <CountUp value={tasks.currentStreak} />}
      </Figure>
      <Figure
        {...shared}
        className="sm:col-span-2 lg:col-span-1"
        label="Tasks done"
        icon={<ListChecks className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />}
        visual={tasks && <TickBar percent={tasks.completionRate} />}
        note={tasks && (tasks.totalAssigned > 0 ? `${tasks.completionRate}% of ${tasks.totalAssigned} assigned` : 'None assigned yet')}
      >
        {tasks && <CountUp value={tasks.completedCount} />}
      </Figure>
      <Figure
        {...shared}
        className="sm:col-span-2 lg:col-span-1"
        label="Solved"
        icon={<Sigma className="w-4 h-4 text-brand-600 dark:text-brand-300" strokeWidth={1.75} />}
        rank={ranks?.totalSolvedRank}
        visual={cf && lc && <SplitBar cf={cf.totalSolved} lc={lc.totalSolved} />}
        note={cf && lc && <SolvedKey cf={cf.totalSolved} lc={lc.totalSolved} />}
      >
        {cf && lc && <CountUp value={cf.totalSolved + lc.totalSolved} format={(n) => n.toLocaleString('en-IN')} />}
      </Figure>
      <Figure
        {...shared}
        className="sm:col-span-3 lg:col-span-1"
        label="Codeforces"
        icon={<PlatformLogo platform="Codeforces" framed className="w-4 h-4 rounded" />}
        rank={ranks?.cfRatingRank}
        visual={cf && <Trend history={cf.ratingHistory} color="var(--series-cf)" />}
        note={
          cf &&
          (cfRating ? (
            <>
              <TierName tier={getCFRatingTier(cfRating)} />
              {cf.maxRating ? `, peak ${cf.maxRating}` : cf.rating === null ? ', last saved' : ''}
            </>
          ) : (
            withoutRating(cf)
          ))
        }
      >
        {cfRating ? <CountUp value={cfRating} /> : <Quiet>Unrated</Quiet>}
      </Figure>
      <Figure
        {...shared}
        className="sm:col-span-3 lg:col-span-1"
        label="LeetCode"
        icon={<PlatformLogo platform="LeetCode" framed className="w-4 h-4 rounded" />}
        rank={ranks?.lcRatingRank}
        visual={lc && <Trend history={lc.ratingHistory} color="var(--series-lc)" />}
        note={
          lc &&
          (lcRating ? (
            <>
              <TierName tier={getLCRatingTier(lcRating)} />
              {lc.attendedContestsCount > 0 ? `, ${plural(lc.attendedContestsCount, 'contest')}` : lc.contestRating === null ? ', last saved' : ''}
            </>
          ) : lc.attendedContestsCount > 0 ? (
            plural(lc.attendedContestsCount, 'contest')
          ) : (
            withoutRating(lc)
          ))
        }
      >
        {lcRating ? <CountUp value={lcRating} /> : <Quiet>Unrated</Quiet>}
      </Figure>
    </dl>
  );
}
