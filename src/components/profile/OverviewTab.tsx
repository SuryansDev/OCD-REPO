'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import CountUp from '@/components/motion/CountUp';
import InView from '@/components/motion/InView';
import PlatformLogo from '@/components/PlatformLogo';
import { mergeContestHistory, type ProfileAnalyticsPayload, type TaskAnalyticsSummary } from '@/lib/profileAnalytics';
import type { Platform } from '@/lib/types';
import { recentRounds } from './contests/format';
import RecentContests from './contests/RecentContests';
import RatingChart from './RatingChart';
import StreakHeatmap from './StreakHeatmap';
import PanelHeader from './ui/PanelHeader';

const RECENT_ROUNDS = 6;

const PLATFORM_COLOR: Record<Platform, string> = {
  LeetCode: 'bg-amber-500',
  Codeforces: 'bg-blue-500',
  AtCoder: 'bg-violet-500',
  CSES: 'bg-teal-500',
  YouTube: 'bg-rose-500',
};

const step = (i: number) => ({ '--i': i }) as CSSProperties;

function MoreButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group -mb-1.5 mt-2.5 self-start inline-flex h-10 lg:h-8 items-center gap-1.5 text-[13px] font-medium text-brand-600 dark:text-brand-300 hover:text-brand-700 dark:hover:text-brand-200 transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      {children}
      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 ease-spring group-hover:translate-x-0.5" />
    </button>
  );
}

function TasksByPlatform({ tasks }: { tasks: TaskAnalyticsSummary }) {
  const recent = [
    ['Today', tasks.completedToday],
    ['Last 7 days', tasks.completedLast7Days],
    ['Last 30 days', tasks.completedLast30Days],
  ] as const;

  return (
    <>
      <PanelHeader title="Tasks by platform" sub="Solved out of assigned" />

      <div className="mt-3 flex items-baseline gap-1.5">
        <CountUp value={tasks.completedCount} className="stat-value-lg" />
        <span className="text-sm text-surface-500 dark:text-surface-400 tabular-nums">/ {tasks.totalAssigned}</span>
        <span className="ml-auto text-sm font-semibold text-surface-900 dark:text-white tabular-nums">{tasks.completionRate}%</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-surface-100 dark:bg-surface-800 overflow-hidden" aria-hidden="true">
        <div className="grow-x flex h-full gap-0.5">
          {tasks.byPlatform
            .filter((p) => p.completed > 0)
            .map((p) => (
              <span key={p.platform} className={PLATFORM_COLOR[p.platform]} style={{ width: `${(p.completed / tasks.totalAssigned) * 100}%` }} />
            ))}
        </div>
      </div>

      <ul className="mt-3 flex-1 flex flex-col">
        {tasks.byPlatform.map((p, i) => (
          <li key={p.platform} className="rise flex-1 flex flex-col justify-center py-1.5" style={step(i)}>
            <div className="flex items-center gap-2 text-[13px] leading-5 tabular-nums">
              <PlatformLogo platform={p.platform} framed className="w-5 h-5" />
              <span className="font-medium text-surface-800 dark:text-surface-200">{p.platform}</span>
              {p.pending > 0 && <span className="text-xs text-surface-500 dark:text-surface-400">{p.pending} pending</span>}
              <span className="ml-auto text-surface-500 dark:text-surface-400">
                <span className="font-semibold text-surface-900 dark:text-white">{p.completed}</span> / {p.total}
              </span>
              <span className="w-9 text-right text-xs text-surface-500 dark:text-surface-400">
                {p.total > 0 ? `${p.completionRate}%` : '—'}
              </span>
            </div>
            <div className="mt-1.5 h-1 rounded-full bg-surface-100 dark:bg-surface-800 overflow-hidden">
              <div
                className={`grow-x h-full rounded-full ${PLATFORM_COLOR[p.platform]}`}
                style={{ width: `${p.total > 0 ? p.completionRate : 0}%`, ...step(i + 2) }}
              />
            </div>
          </li>
        ))}
      </ul>

      <dl className="mt-3 pt-3 grid grid-cols-3 border-t border-surface-200/80 dark:border-surface-800 tabular-nums">
        {recent.map(([label, count]) => (
          <div key={label}>
            <dt className="stat-label">{label}</dt>
            <dd
              className="text-sm font-semibold text-surface-900 dark:text-white"
              style={{ color: count > 0 ? 'var(--delta-up)' : undefined }}
            >
              {count > 0 ? `+${count}` : count}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

interface OverviewTabProps {
  analytics: ProfileAnalyticsPayload;
  isOwnProfile: boolean;
  canEdit: boolean;
  todayIST: string;
  onOpenTasks: () => void;
  onOpenContests: () => void;
  onOpenPersonal: () => void;
}

export default function OverviewTab({ analytics, isOwnProfile, canEdit, todayIST, onOpenTasks, onOpenContests, onOpenPersonal }: OverviewTabProps) {
  const { tasks, codeforces, leetcode } = analytics;
  const history = useMemo(
    () => mergeContestHistory(codeforces.ratingHistory, leetcode.ratingHistory),
    [codeforces.ratingHistory, leetcode.ratingHistory]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 [&>*]:min-w-0">
      <div className="lg:col-span-8 grid [&>*]:min-w-0">
        <RatingChart codeforces={codeforces} leetcode={leetcode} canEdit={canEdit} onJumpToSettings={onOpenPersonal} />
      </div>

      <InView as="section" className="panel p-4 sm:p-5 flex flex-col lg:col-span-4">
        <PanelHeader
          title="Recent contests"
          sub={`${history.length} rated ${history.length === 1 ? 'round' : 'rounds'} recorded`}
          className="mb-3 tabular-nums"
        />
        <RecentContests contests={recentRounds(history, [codeforces.latestContest, leetcode.latestContest], RECENT_ROUNDS)} />
        <MoreButton onClick={onOpenContests}>See full contest history</MoreButton>
      </InView>

      <div className="lg:col-span-8 grid [&>*]:min-w-0">
        <StreakHeatmap tasks={tasks} codeforces={codeforces} leetcode={leetcode} isOwnProfile={isOwnProfile} todayIST={todayIST} />
      </div>

      <InView as="section" className="panel p-4 sm:p-5 flex flex-col lg:col-span-4">
        <TasksByPlatform tasks={tasks} />
        <MoreButton onClick={onOpenTasks}>See all tasks and skills</MoreButton>
      </InView>
    </div>
  );
}
