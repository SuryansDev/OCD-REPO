'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Platform } from '@/lib/types';
import {
  formatShortDateLabel,
  type PlatformTaskBreakdown,
  type RecentProfileTask,
  type TaskAnalyticsSummary,
} from '@/lib/profileAnalytics';
import CountUp from '@/components/motion/CountUp';
import InView from '@/components/motion/InView';
import SegmentedControl from '@/components/motion/SegmentedControl';
import PlatformLogo from '@/components/PlatformLogo';
import CompletionRing from './skills/CompletionRing';
import PanelHeader from './ui/PanelHeader';
import Stat from './ui/Stat';
import { ArrowRight, CheckCircle2, ChevronDown, Clock, ExternalLink, ListChecks, Lock } from 'lucide-react';

interface TasksAnalyticsCardProps {
  tasks: TaskAnalyticsSummary;
  recentTasks: RecentProfileTask[];
  canViewTaskDetails: boolean;
  isOwnProfile: boolean;
}

type Filter = 'all' | 'Completed' | 'Pending';

const PREVIEW_COUNT = 8;

const PLATFORM_BAR: Record<Platform, { fill: string; track: string }> = {
  LeetCode: { fill: 'bg-amber-500', track: 'bg-amber-500/[0.18]' },
  Codeforces: { fill: 'bg-blue-500', track: 'bg-blue-500/[0.18]' },
  AtCoder: { fill: 'bg-violet-500', track: 'bg-violet-500/[0.18]' },
  CSES: { fill: 'bg-teal-500', track: 'bg-teal-500/[0.18]' },
  YouTube: { fill: 'bg-red-500', track: 'bg-red-500/[0.18]' },
};

const HAIRLINE = 'border-surface-200/80 dark:border-surface-800';
const TEXT_ACTION =
  'inline-flex items-center gap-1.5 h-10 sm:h-8 text-[13px] font-medium text-brand-600 dark:text-brand-300 hover:text-brand-700 dark:hover:text-brand-200 transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

const plus = (value: number) => (value > 0 ? `+${value}` : '0');

function Summary({ tasks }: { tasks: TaskAnalyticsSummary }) {
  const rows = [
    { label: 'Completed', value: tasks.completedCount, swatch: 'bg-emerald-500' },
    { label: 'Pending', value: tasks.pendingCount, swatch: 'bg-amber-500' },
    { label: 'Assigned', value: tasks.totalAssigned, swatch: '' },
  ];
  const pace = [
    { label: 'Today', value: tasks.completedToday },
    { label: 'Last 7 days', value: tasks.completedLast7Days },
    { label: 'Last 30 days', value: tasks.completedLast30Days },
  ];

  return (
    <div>
      <div className="flex items-center gap-5">
        <CompletionRing
          completed={tasks.completedCount}
          total={tasks.totalAssigned}
          percent={tasks.totalAssigned > 0 ? tasks.completionRate : null}
        />
        <dl className="flex-1 min-w-0">
          {rows.map((row, i) => (
            <div key={row.label} className={`flex items-center justify-between gap-3 h-9 text-[13px] ${i > 0 ? `border-t ${HAIRLINE}` : ''}`}>
              <dt className="flex items-center gap-2 text-surface-600 dark:text-surface-400">
                <span className={`w-2 h-2 rounded-full ${row.swatch}`} />
                {row.label}
              </dt>
              <dd className="font-semibold text-surface-900 dark:text-white"><CountUp value={row.value} /></dd>
            </div>
          ))}
        </dl>
      </div>
      <dl className={`grid grid-cols-3 mt-4 pt-3 border-t ${HAIRLINE}`}>
        {pace.map((item, i) => (
          <Stat
            key={item.label}
            label={item.label}
            value={<CountUp value={item.value} format={plus} />}
            className={i > 0 ? `pl-4 border-l ${HAIRLINE}` : ''}
          />
        ))}
      </dl>
    </div>
  );
}

function PlatformRow({ item, index }: { item: PlatformTaskBreakdown; index: number }) {
  const bar = PLATFORM_BAR[item.platform];
  const assigned = item.total > 0;
  return (
    <li className="group flex items-center gap-3">
      <PlatformLogo platform={item.platform} framed className="w-7 h-7 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[18px]">
          <p className="truncate">
            <span className="font-medium text-surface-900 dark:text-surface-100">{item.platform}</span>{' '}
            <span className="text-xs text-surface-500 dark:text-surface-400 tabular-nums ml-1">
              {assigned ? item.pending > 0 && `${item.pending} pending` : 'None assigned'}
            </span>
          </p>
          <p className="shrink-0 tabular-nums text-surface-500 dark:text-surface-400">
            <span className="font-semibold text-surface-900 dark:text-white">{item.completed}</span> / {item.total}
            <span className="inline-block w-10 text-right text-xs">
              {assigned ? <>{item.completionRate}%<span className="sr-only"> completed</span></> : <span aria-hidden="true">—</span>}
            </span>
          </p>
        </div>
        <div className={`h-1 mt-1.5 rounded-full ${assigned ? bar.track : 'bg-surface-100 dark:bg-surface-800'}`}>
          {assigned && item.completed > 0 && (
            <div
              className={`grow-x h-full rounded-full transition-[filter] group-hover:brightness-110 ${bar.fill}`}
              style={{ width: `${item.completionRate}%`, ['--i' as string]: index + 2 }}
            />
          )}
        </div>
      </div>
    </li>
  );
}

function TaskRow({ task, index }: { task: RecentProfileTask; index: number }) {
  const done = task.status === 'Completed';
  return (
    <li className={`rise flex border-b ${HAIRLINE}`} style={{ ['--i' as string]: Math.min(index, 8) * 0.4 }}>
      <a
        href={task.link}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex-1 min-w-0 flex items-center gap-3 min-h-[46px] -mx-2 px-2 rounded-lg hover:bg-surface-100/70 dark:hover:bg-white/[0.035] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
      >
        <PlatformLogo platform={task.platform} framed className="w-7 h-7 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] leading-[18px] font-medium text-surface-900 dark:text-surface-100">
            <span className="truncate" title={task.formattedTitle}>{task.formattedTitle}</span>
            <ExternalLink aria-hidden="true" className="w-3 h-3 shrink-0 text-surface-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" />
          </span>
          <span className="block text-xs leading-4 text-surface-500 dark:text-surface-400 tabular-nums truncate">
            {done && task.completed_at
              ? `Solved ${formatShortDateLabel(task.completed_at)}`
              : `Assigned ${formatShortDateLabel(task.assigned_date)}`}
            {/* The logo already says it where space is short */}
            <span className="sr-only sm:not-sr-only sm:whitespace-nowrap md:sr-only lg:not-sr-only lg:whitespace-nowrap"> on {task.platform}</span>
          </span>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
            done ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {done ? <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" /> : <Clock aria-hidden="true" className="w-3.5 h-3.5" />}
          {done ? 'Solved' : 'Pending'}
        </span>
      </a>
    </li>
  );
}

interface RecentAssignmentsProps {
  tasks: RecentProfileTask[];
  isOwnProfile: boolean;
  expanded: boolean;
  onExpand: (expanded: boolean) => void;
}

function RecentAssignments({ tasks, isOwnProfile, expanded, onExpand }: RecentAssignmentsProps) {
  const [filter, setFilter] = useState<Filter>('all');

  const filters = useMemo(() => {
    const solved = tasks.filter((t) => t.status === 'Completed').length;
    return [
      { key: 'all' as const, label: `All ${tasks.length}` },
      { key: 'Completed' as const, label: `Solved ${solved}` },
      { key: 'Pending' as const, label: `Pending ${tasks.length - solved}` },
    ];
  }, [tasks]);

  const matching = filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);
  const visible = expanded ? matching : matching.slice(0, PREVIEW_COUNT);
  const canExpand = matching.length > PREVIEW_COUNT;

  return (
    <>
      <PanelHeader title="Recent assignments" className="mb-3">
        {tasks.length > 0 && (
          <SegmentedControl items={filters} value={filter} onChange={setFilter} ariaLabel="Filter recent assignments" size="card" className="sm:-my-[5px]" />
        )}
      </PanelHeader>

      {matching.length === 0 ? (
        <div key={filter} className="rise flex-1 flex flex-col items-center justify-center gap-3 py-10 text-center text-[13px] text-surface-500 dark:text-surface-400">
          <ListChecks aria-hidden="true" className="w-5 h-5 text-surface-400" />
          {tasks.length === 0 ? 'No assignments recorded yet.' : 'No tasks match the selected filter.'}
        </div>
      ) : (
        <ul
          key={filter}
          className={`flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 md:gap-x-8 content-start ${
            // The rows share the height of the panel next to this one, and keep it when a filter leaves fewer
            expanded ? '' : 'lg:content-stretch lg:[grid-template-rows:repeat(8,minmax(46px,1fr))]'
          }`}
        >
          {visible.map((task, i) => (
            <TaskRow key={task.id} task={task} index={i < PREVIEW_COUNT ? i : i - PREVIEW_COUNT} />
          ))}
        </ul>
      )}

      {(canExpand || isOwnProfile) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 mt-2 -mb-2">
          {canExpand && (
            <button type="button" onClick={() => onExpand(!expanded)} aria-expanded={expanded} className={TEXT_ACTION}>
              {expanded ? 'Show fewer' : `Show all ${matching.length}`}
              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ease-spring ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}
          {isOwnProfile && (
            <Link href="/dashboard" className={`group ml-auto ${TEXT_ACTION}`}>
              Go to assignments
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      )}
    </>
  );
}

export default function TasksAnalyticsCard({ tasks, recentTasks, canViewTaskDetails, isOwnProfile }: TasksAnalyticsCardProps) {
  const [expanded, setExpanded] = useState(false);

  // Beside the list this panel is one column. Alone, or on a tablet, it has room for two.
  const columns = canViewTaskDetails
    ? 'md:grid-cols-2 md:gap-x-10 lg:grid-cols-1'
    : 'md:grid-cols-2 md:gap-x-10';
  const divider = canViewTaskDetails
    ? 'pt-4 border-t md:pt-0 md:border-t-0 lg:pt-4 lg:border-t'
    : 'pt-4 border-t md:pt-0 md:border-t-0';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <InView
        as="section"
        className={`panel p-4 sm:p-5 flex flex-col ${canViewTaskDetails ? 'lg:col-span-5' : 'lg:col-span-12'} ${
          // Next to the long list it stays in view instead of stretching
          expanded ? 'lg:self-start lg:sticky lg:top-20' : ''
        }`}
      >
        <PanelHeader
          title="Assigned tasks"
          sub={<span className="block text-balance">Mentor-assigned problems across LeetCode, Codeforces, CSES, and YouTube</span>}
          className="mb-4"
        />
        <div className={`flex-1 grid content-between items-center gap-y-4 ${columns}`}>
          <Summary tasks={tasks} />
          <ul aria-label="Completion by platform" className={`space-y-3.5 ${HAIRLINE} ${divider}`}>
            {tasks.byPlatform.map((item, i) => (
              <PlatformRow key={item.platform} item={item} index={i} />
            ))}
          </ul>
        </div>
        {!canViewTaskDetails && (
          <p className={`flex items-start gap-2 mt-4 pt-4 border-t text-[13px] leading-5 text-surface-500 dark:text-surface-400 ${HAIRLINE}`}>
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="text-pretty">
              Individual task list is private to this member and their mentors. Aggregate completion counts are shown above.
            </span>
          </p>
        )}
      </InView>

      {canViewTaskDetails && (
        <InView as="section" className="panel p-4 sm:p-5 lg:col-span-7 flex flex-col">
          <RecentAssignments tasks={recentTasks} isOwnProfile={isOwnProfile} expanded={expanded} onExpand={setExpanded} />
        </InView>
      )}
    </div>
  );
}
