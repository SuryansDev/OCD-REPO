'use client';

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Snowflake } from 'lucide-react';
import {
  buildHeatmapGrid,
  formatShortDateLabel,
  mergeDailyCounts,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
  type TaskAnalyticsSummary,
} from '@/lib/profileAnalytics';
import CountUp from '@/components/motion/CountUp';
import InView from '@/components/motion/InView';
import SegmentedControl from '@/components/motion/SegmentedControl';
import ActivityCalendar, { type ActivitySource } from './streak/ActivityCalendar';
import Flame from './streak/Flame';
import styles from './streak/streak.module.css';
import PanelHeader from './ui/PanelHeader';
import Stat from './ui/Stat';

interface StreakHeatmapProps {
  tasks: TaskAnalyticsSummary;
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
  isOwnProfile: boolean;
  todayIST: string;
}

const SOURCES = [
  { key: 'ocd', label: 'OCD Tasks' },
  { key: 'combined', label: 'All Activity' },
] as const;

const RANGES = [
  { key: 26, label: '6M', ariaLabel: '6M: last 6 months' },
  { key: 52, label: '1Y', ariaLabel: '1Y: last year' },
] as const;

const step = (i: number) => ({ '--i': i }) as CSSProperties;
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** How far the current streak is from the longest one. */
function RecordMeter({ streak, best }: { streak: number; best: number }) {
  const toGo = best - streak;
  return (
    <div className="w-full sm:w-[232px]">
      <p className="mb-2 flex items-baseline justify-between gap-3 text-xs text-surface-500 dark:text-surface-400 tabular-nums">
        <span>{toGo > 0 ? `${days(toGo)} to match the best` : 'Best streak so far'}</span>
        <span>
          <span className="font-semibold text-surface-900 dark:text-white">{streak}</span> / {best}
        </span>
      </p>
      <div className={styles.meter} style={{ '--share': streak / best } as CSSProperties}>
        <span />
      </div>
    </div>
  );
}

export default function StreakHeatmap({ tasks, codeforces, leetcode, isOwnProfile, todayIST }: StreakHeatmapProps) {
  const [source, setSource] = useState<ActivitySource>('ocd');
  const [weeksCount, setWeeksCount] = useState<26 | 52>(26);

  const external = useMemo(
    () => mergeDailyCounts(leetcode.dailySubmissionCounts, codeforces.dailySubmissionCounts),
    [leetcode.dailySubmissionCounts, codeforces.dailySubmissionCounts]
  );
  const hasExternalActivity = Object.keys(external).length > 0;
  const combined = source === 'combined' && hasExternalActivity;

  const [year, shown] = useMemo(() => {
    const counts = combined ? mergeDailyCounts(tasks.dailyTaskCounts, external) : tasks.dailyTaskCounts;
    const build = (weeks: number) => buildHeatmapGrid(counts, todayIST, weeks, tasks.dailyTaskCounts, external);
    const wholeYear = build(52);
    return [wholeYear, weeksCount === 52 ? wholeYear : build(weeksCount)];
  }, [combined, tasks.dailyTaskCounts, external, todayIST, weeksCount]);

  const streak = tasks.currentStreak;
  const best = Math.max(tasks.maxStreak, streak);
  const unsolved = isOwnProfile && streak > 0 && !tasks.solvedToday;
  const covered = unsolved && tasks.safeToday;
  const atRisk = unsolved && !covered;

  const stats: { label: string; value: ReactNode; note: string; title?: string }[] = [
    { label: 'Longest streak', value: <CountUp value={tasks.maxStreak} />, note: 'All-time best (OCD)' },
    {
      label: 'Active days',
      value: <CountUp value={shown.activeDays} />,
      note: `${shown.totalCount.toLocaleString()} ${combined ? 'actions' : 'tasks'} in ${weeksCount} weeks`,
    },
    {
      label: 'All-time active days',
      value: <CountUp value={tasks.activeTaskDays} />,
      note: 'With an OCD task',
      title: 'Days with an OCD task solved',
    },
    leetcode.lcStreak !== null
      ? {
          label: 'LeetCode streak',
          value: <CountUp value={leetcode.lcStreak} />,
          note: `${leetcode.lcTotalActiveDays ?? 0} LC active days`,
          title: `${leetcode.lcTotalActiveDays ?? 0} total active days on LeetCode`,
        }
      : {
          label: 'Last active',
          value: tasks.lastSolveDate ? formatShortDateLabel(tasks.lastSolveDate) : 'No solves yet',
          note: 'Last completed task',
        },
  ];

  return (
    <InView as="section" className="panel h-full p-4 sm:p-5 flex flex-col">
      <PanelHeader title="Streaks & consistency" sub="Daily task streak and coding activity, in IST">
        {hasExternalActivity && (
          <SegmentedControl items={SOURCES} value={source} onChange={setSource} ariaLabel="Activity to show" size="card" />
        )}
        <SegmentedControl items={RANGES} value={weeksCount} onChange={setWeeksCount} ariaLabel="Time range" size="card" />
      </PanelHeader>

      <div className="mt-5 flex-1 flex flex-col justify-between gap-5">
        <div className="rise flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="flex items-center gap-3.5">
            <Flame state={streak === 0 ? 'out' : unsolved ? 'low' : 'lit'} />
            <div>
              <p className="flex items-baseline gap-2">
                <CountUp value={streak} className="stat-value-lg" />
                <span className="text-sm font-medium text-surface-600 dark:text-surface-300">
                  {streak === 1 ? 'day' : 'days'} in a row
                </span>
              </p>
              <p className="flex h-5 items-center text-xs font-medium">
                {tasks.solvedToday ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Solved today
                  </span>
                ) : atRisk ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Complete 1 task today to keep streak
                  </span>
                ) : covered ? (
                  <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                    <Snowflake className="w-3.5 h-3.5 shrink-0" /> {tasks.pendingCount > 0 ? 'A freeze covers today if you miss it' : 'Nothing is pending, so your streak is safe'}
                  </span>
                ) : (
                  <span className="text-surface-500 dark:text-surface-400">
                    {streak > 0 ? 'Current streak' : 'No streak running right now'}
                  </span>
                )}
              </p>
            </div>
          </div>
          {best > 0 && <RecordMeter streak={streak} best={best} />}
        </div>

        <dl className="grid grid-cols-2 min-[360px]:grid-cols-[repeat(2,minmax(max-content,1fr))] sm:grid-cols-[repeat(4,auto)] md:grid-cols-[repeat(4,minmax(max-content,1fr))] gap-y-4 py-4 border-y border-surface-200/80 dark:border-surface-800">
          {stats.map(({ label, value, note, title }, i) => (
            <Stat
              key={label}
              label={label}
              value={value}
              note={<span title={title}>{note}</span>}
              className={`rise ${i % 2 ? 'border-l pl-3 md:pl-4' : 'pr-2'} ${i === 2 ? 'sm:border-l sm:pl-3 md:pl-4' : ''} ${i < 3 ? 'sm:pr-2 md:pr-3' : ''} border-surface-200/80 dark:border-surface-800`}
              style={step(i)}
            />
          ))}
        </dl>

        <ActivityCalendar year={year} shown={shown} source={combined ? 'combined' : 'ocd'} keptDays={tasks.keptDays} />
      </div>
    </InView>
  );
}
