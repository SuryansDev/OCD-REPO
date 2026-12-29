'use client';

import type { CSSProperties } from 'react';
import PlatformBadge from '@/components/PlatformBadge';
import { getTodayIST } from '@/lib/dateUtils';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import type { Task } from '@/lib/types';
import { CheckSquare, ExternalLink, Loader2, Target } from 'lucide-react';
import SheetTag from './SheetTag';
import { pickNextTasks } from './taskGroups';

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function daysWaiting(task: Task, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(task.assigned_date)) / 86_400_000);
  return days <= 0 ? 'Assigned today' : `Waiting ${plural(days, 'day')}`;
}

function Pick({ label, task, today, main, index, busyTaskId, onToggle }: {
  label: string;
  task: Task;
  today: string;
  /** The one to start with. */
  main: boolean;
  index: number;
  busyTaskId: number | null;
  onToggle: (task: Task) => void;
}) {
  const title = formatProblemTitle(task.problem_slug_or_id, task.platform);
  // Nothing can check these two, so the student ticks them off
  const selfCheck = task.platform === 'YouTube' || task.platform === 'CSES';
  return (
    <li
      style={{ '--i': index } as CSSProperties}
      className="row-in min-w-0 flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-xl bg-surface-50/70 dark:bg-surface-850/70 border border-surface-200 dark:border-surface-800"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <PlatformBadge platform={task.platform} size="md" />
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">{label}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-surface-900 dark:text-surface-100">
            <span className="truncate" title={title}>{title}</span>
            {task.platform === 'Codeforces' && <SheetTag problemId={task.problem_slug_or_id} />}
          </p>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">{daysWaiting(task, today)}</p>
        </div>
      </div>
      <div className="flex gap-2 shrink-0 max-sm:[&>*]:flex-1">
        {selfCheck && (
          <button
            type="button"
            onClick={() => onToggle(task)}
            disabled={busyTaskId !== null}
            aria-label={`Self check: ${title}`}
            className="btn-secondary py-2 px-3.5 text-xs disabled:opacity-50"
          >
            {busyTaskId === task.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckSquare className="w-3.5 h-3.5" />}
            Self Check
          </button>
        )}
        <a
          href={getTaskLink(task)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${title} on ${task.platform}`}
          className={`${main ? 'btn-primary shadow-md shadow-brand-500/20' : 'btn-secondary'} py-2 px-3.5 text-xs`}
        >
          {task.platform === 'YouTube' ? 'Watch' : 'Solve'}
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </li>
  );
}

/** What to open now: the newest question, and the one that has waited longest. Nothing pending, no card. */
export default function SolveNextCard({ tasks, busyTaskId, onToggle }: {
  tasks: Task[];
  busyTaskId: number | null;
  onToggle: (task: Task) => void;
}) {
  const today = getTodayIST();
  const picks = pickNextTasks(tasks, today);
  if (picks.length === 0) return null;

  return (
    <section className="card card-in p-6" aria-labelledby="solve-next" style={{ '--i': 1 } as CSSProperties}>
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 bg-emerald-100 dark:bg-emerald-950/80 rounded-xl text-emerald-600 dark:text-emerald-300 shadow-sm shadow-emerald-500/10">
          <Target className="w-5 h-5" />
        </div>
        <div>
          <h2 id="solve-next" className="text-xl font-bold text-surface-900 dark:text-surface-100">Solve Next</h2>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">{picks.length > 1 ? 'Your newest question and the one waiting longest' : 'The only question waiting for you'}</p>
        </div>
      </div>

      <ul className={`grid gap-3 ${picks.length > 1 ? 'lg:grid-cols-2' : ''}`}>
        {picks.map((pick, i) => (
          <Pick key={pick.task.id} {...pick} today={today} main={i === 0} index={i} busyTaskId={busyTaskId} onToggle={onToggle} />
        ))}
      </ul>
    </section>
  );
}
