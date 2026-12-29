'use client';

import CountUp from '@/components/motion/CountUp';
import type { Task, UserProfile } from '@/lib/types';
import { Loader2, CheckCircle2, Clock, Flame, Users, Sparkles } from 'lucide-react';
import SolveNextLink from './SolveNextLink';

export default function OverviewStrip({ profile, taskCount, completedCount, pendingCount, nextTask, streak, menteeCount, mentorCount, syncing, onSync }: {
  profile: UserProfile | null;
  taskCount: number;
  completedCount: number;
  pendingCount: number;
  nextTask: Task | null;
  streak: { current_streak?: number; max_streak?: number } | null;
  menteeCount: number;
  mentorCount: number;
  syncing: boolean;
  onSync: () => void;
}) {
  const completionRate = taskCount > 0 ? Math.round((completedCount / taskCount) * 100) : 0;

  return (
    <section className="space-y-4">
      <div className="fade-in flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-surface-900 dark:text-surface-100 tracking-tight flex items-center gap-2.5 flex-wrap">
            <span>Workspace Overview</span>
            {profile?.year && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-800/70">
                Year {profile.year}
              </span>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-surface-500 dark:text-surface-400 mt-1">
            {pendingCount === 0 && taskCount > 0
              ? 'All assigned tasks completed — submissions and streak are up to date.'
              : pendingCount > 0
              ? `${pendingCount} pending ${pendingCount === 1 ? 'assignment' : 'assignments'} awaiting completion.`
              : 'Assignments, competitive programming rankings, and mentorship activity.'}
          </p>
        </div>

        {pendingCount > 0 && (
          <div className="flex items-center gap-2 min-w-0">
            {nextTask && <SolveNextLink task={nextTask} />}
            <button
              onClick={onSync}
              disabled={syncing}
              className="btn-secondary py-2 px-4 text-xs shrink-0"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-600 dark:text-brand-400" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              )}
              {syncing ? 'Verifying submissions…' : 'Quick Sync'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div style={{ '--i': 0 } as React.CSSProperties} className="card card-in p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">Pending</p>
            <p className={`text-2xl font-black mt-0.5 tabular-nums ${pendingCount === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
              <CountUp value={pendingCount} />
            </p>
            <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">
              {pendingCount === 0 ? 'All caught up' : 'To solve'}
            </p>
          </div>
          <div className={`p-2.5 rounded-xl ${pendingCount === 0 ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400' : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'}`}>
            {pendingCount === 0 ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          </div>
        </div>

        <div style={{ '--i': 1 } as React.CSSProperties} className="card card-in p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">Completion</p>
              <p className="text-2xl font-black text-surface-900 dark:text-surface-100 mt-0.5 tabular-nums">
                {taskCount > 0 ? <CountUp value={completionRate} format={(n) => `${n}%`} /> : '—'}
              </p>
            </div>
            <span className="text-xs font-bold text-brand-600 dark:text-brand-400 tabular-nums">
              {completedCount}/{taskCount}
            </span>
          </div>
          <div className="w-full h-1.5 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden mt-2.5">
            <div
              className="grow-x h-full bg-gradient-to-r from-brand-500 to-emerald-500 rounded-full transition-[width] duration-700 ease-smooth"
              style={{ width: `${completionRate}%` }}
            />
          </div>
        </div>

        <div style={{ '--i': 2 } as React.CSSProperties} className="card card-in p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">Daily Streak</p>
            <p className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-0.5 tabular-nums">
              {streak ? <CountUp value={streak.current_streak || 0} /> : '—'}
            </p>
            <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
              Best: {streak ? (streak.max_streak || 0) : '—'} days
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div style={{ '--i': 3 } as React.CSSProperties} className="card card-in p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
              {menteeCount > 0 ? 'My Cohort' : 'Mentors'}
            </p>
            <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-0.5 tabular-nums">
              <CountUp value={menteeCount > 0 ? menteeCount : mentorCount} />
            </p>
            <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">
              {menteeCount > 0
                ? `${menteeCount === 1 ? 'Mentee' : 'Mentees'} active`
                : `${mentorCount === 1 ? 'Mentor' : 'Mentors'} linked`}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>
    </section>
  );
}
