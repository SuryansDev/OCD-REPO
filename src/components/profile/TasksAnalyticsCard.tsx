'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Platform } from '@/lib/types';
import {
  formatShortDateLabel,
  type RecentProfileTask,
  type TaskAnalyticsSummary,
} from '@/lib/profileAnalytics';
import PlatformLogo from '@/components/PlatformLogo';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  ListChecks,
  Lock,
  ArrowRight,
} from 'lucide-react';

interface TasksAnalyticsCardProps {
  tasks: TaskAnalyticsSummary;
  recentTasks: RecentProfileTask[];
  canViewTaskDetails: boolean;
  isOwnProfile: boolean;
}

const PLATFORM_BAR_STYLES: Record<Platform, { bar: string; badge: string; label: string }> = {
  LeetCode: {
    bar: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    label: 'LeetCode',
  },
  Codeforces: {
    bar: 'bg-blue-500',
    badge: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    label: 'Codeforces',
  },
  CSES: {
    bar: 'bg-teal-500',
    badge: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
    label: 'CSES',
  },
  YouTube: {
    bar: 'bg-rose-500',
    badge: 'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
    label: 'YouTube',
  },
};

export default function TasksAnalyticsCard({
  tasks,
  recentTasks,
  canViewTaskDetails,
  isOwnProfile,
}: TasksAnalyticsCardProps) {
  const [filter, setFilter] = useState<'all' | 'Completed' | 'Pending'>('all');

  const filteredTasks = useMemo(() => {
    if (filter === 'all') return recentTasks;
    return recentTasks.filter((t) => t.status === filter);
  }, [recentTasks, filter]);

  // SVG Donut math
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(100, Math.max(0, tasks.completionRate)) / 100) * circumference;

  return (
    <div className="card p-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/70">
            <ListChecks className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
              Assigned Tasks &amp; Completion
            </h2>
            <p className="text-xs text-surface-500 dark:text-surface-400">
              Mentor-assigned problems across LeetCode, Codeforces, CSES, and YouTube
            </p>
          </div>
        </div>

        {isOwnProfile && (
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 transition-colors self-start sm:self-auto"
          >
            Go to Assignments <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {/* Top Grid: Radial Donut + Velocity + Platform Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Donut + Velocity */}
        <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 p-4 rounded-2xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800">
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="9"
                className="stroke-surface-200 dark:stroke-surface-800"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={tasks.totalAssigned > 0 ? strokeOffset : circumference}
                className="stroke-emerald-500 dark:stroke-emerald-400 transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xl font-black text-surface-900 dark:text-surface-100 tabular-nums">
                {tasks.totalAssigned > 0 ? `${tasks.completionRate}%` : '—'}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                Done
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 w-full">
            <div className="rounded-xl bg-white dark:bg-surface-900 border border-surface-200/70 dark:border-surface-800 p-2.5">
              <div className="text-[10px] font-bold uppercase text-surface-400">Completed</div>
              <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {tasks.completedCount}
                <span className="text-xs font-medium text-surface-400 ml-1">
                  / {tasks.totalAssigned}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-surface-900 border border-surface-200/70 dark:border-surface-800 p-2.5">
              <div className="text-[10px] font-bold uppercase text-surface-400">Pending</div>
              <div
                className={`text-lg font-black tabular-nums ${
                  tasks.pendingCount === 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {tasks.pendingCount}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-surface-900 border border-surface-200/70 dark:border-surface-800 p-2.5">
              <div className="text-[10px] font-bold uppercase text-surface-400">Last 7 Days</div>
              <div className="text-base font-black text-brand-600 dark:text-brand-400 tabular-nums">
                +{tasks.completedLast7Days}
              </div>
            </div>
            <div className="rounded-xl bg-white dark:bg-surface-900 border border-surface-200/70 dark:border-surface-800 p-2.5">
              <div className="text-[10px] font-bold uppercase text-surface-400">Last 30 Days</div>
              <div className="text-base font-black text-surface-900 dark:text-surface-100 tabular-nums">
                +{tasks.completedLast30Days}
              </div>
            </div>
          </div>
        </div>

        {/* Per-Platform Breakdown */}
        <div className="lg:col-span-7 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            By Platform
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tasks.byPlatform.map((item) => {
              const style = PLATFORM_BAR_STYLES[item.platform];
              return (
                <div
                  key={item.platform}
                  className="p-3.5 rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <PlatformLogo platform={item.platform} framed className="w-5 h-5" />
                      <span className="text-xs font-bold text-surface-800 dark:text-surface-200">
                        {style.label}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-surface-900 dark:text-surface-100 tabular-nums">
                      {item.completed}
                      <span className="text-surface-400 font-medium"> / {item.total}</span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-200/80 dark:bg-surface-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
                      style={{ width: `${item.total > 0 ? item.completionRate : 0}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-surface-500 dark:text-surface-400 tabular-nums">
                    <span>{item.total > 0 ? `${item.completionRate}% completed` : 'None assigned'}</span>
                    {item.pending > 0 && <span>{item.pending} pending</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Tasks List (Permission-gated) */}
      <div className="mt-6 pt-5 border-t border-surface-200/80 dark:border-surface-800">
        {!canViewTaskDetails ? (
          <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/70 dark:border-surface-800 px-4 py-3 flex items-center gap-2.5 text-xs text-surface-500 dark:text-surface-400">
            <Lock className="w-4 h-4 text-surface-400 shrink-0" />
            <span>
              Individual task list is private to this member and their mentors. Aggregate completion counts are shown above.
            </span>
          </div>
        ) : (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                Recent Assignments ({recentTasks.length})
              </h3>
              {recentTasks.length > 0 && (
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-surface-100 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 text-[11px] font-bold self-start sm:self-auto">
                  {(['all', 'Completed', 'Pending'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        filter === tab
                          ? 'bg-white dark:bg-surface-800 text-brand-600 dark:text-brand-300 shadow-xs'
                          : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-200'
                      }`}
                    >
                      {tab === 'all' ? 'All' : tab === 'Completed' ? 'Solved' : 'Pending'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-surface-200 dark:border-surface-800 py-6 text-center text-xs text-surface-500 dark:text-surface-400">
                {recentTasks.length === 0
                  ? 'No assignments recorded yet.'
                  : 'No tasks match the selected filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {filteredTasks.slice(0, 12).map((task) => {
                  const style = PLATFORM_BAR_STYLES[task.platform];
                  const isDone = task.status === 'Completed';
                  return (
                    <a
                      key={task.id}
                      href={task.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-50/80 dark:bg-surface-850/80 border border-surface-200/80 dark:border-surface-800 hover:border-brand-300 dark:hover:border-brand-700 transition-all"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${style.badge}`}>
                            {task.platform === 'LeetCode'
                              ? 'LC'
                              : task.platform === 'Codeforces'
                                ? 'CF'
                                : task.platform === 'YouTube'
                                  ? 'YT'
                                  : 'CSES'}
                          </span>
                          <span className="text-[11px] text-surface-400 tabular-nums">
                            {formatShortDateLabel(isDone && task.completed_at ? task.completed_at : task.assigned_date)}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-surface-900 dark:text-surface-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 truncate flex items-center gap-1">
                          <span className="truncate">{task.formattedTitle}</span>
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                        </p>
                      </div>
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70 shrink-0">
                          <CheckCircle2 className="w-3 h-3" /> Solved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70 shrink-0">
                          <Clock className="w-3 h-3" /> Pending
                        </span>
                      )}
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
