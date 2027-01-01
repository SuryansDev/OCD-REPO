'use client';

import { useMemo, useState } from 'react';
import { solvePath } from '@/lib/judge';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import type { Streak } from '@/lib/streaks';
import type { Task } from '@/lib/types';
import FreezeStatus from './FreezeStatus';
import Pager from './Pager';
import SheetTag from './SheetTag';
import SegmentedControl from '@/components/motion/SegmentedControl';
import { Loader2, CheckCircle, CheckCircle2, CircleDashed, Code2, Clock, X, ExternalLink, Check, Video, CheckSquare, Square, Search } from 'lucide-react';

const TASKS_PER_PAGE = 10;

const TITLE_LINK =
  'font-semibold text-surface-900 dark:text-surface-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 inline-flex items-center gap-1.5 min-w-0 truncate transition-colors';

/** Opens the question: here when it can be solved on this site, with the judge one click further. */
function ProblemLink({ task }: { task: Task }) {
  const onSite = solvePath(task.platform, task.problem_slug_or_id);
  const title = <span className="truncate">{formatProblemTitle(task.problem_slug_or_id, task.platform)}</span>;

  return (
    <span className="flex items-center gap-1.5 max-w-[200px] sm:max-w-[260px]">
      {onSite ? (
        <>
          {/* A plain <a>: the extension needs a fresh page */}
          <a href={onSite} className={TITLE_LINK} title={`Solve ${task.problem_slug_or_id} here`}>
            {title}
            {task.platform === 'Codeforces' && <SheetTag problemId={task.problem_slug_or_id} />}
          </a>
          <a
            href={getTaskLink(task)}
            target="_blank"
            rel="noopener noreferrer"
            title={`Open on ${task.platform}`}
            aria-label={`Open on ${task.platform}`}
            className="shrink-0 p-0.5 rounded text-surface-300 dark:text-surface-600 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </>
      ) : (
        <a href={getTaskLink(task)} target="_blank" rel="noopener noreferrer" className={TITLE_LINK} title={task.problem_slug_or_id}>
          {title}
          <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-brand-500 dark:text-brand-400 shrink-0 transition-opacity" />
        </a>
      )}
    </span>
  );
}

export default function AssignmentsCard({ tasks, streak, completedCount, pendingCount, syncing, togglingTaskId, onSync, onToggleSelfCheck }: {
  tasks: Task[];
  streak: Streak;
  completedCount: number;
  pendingCount: number;
  syncing: boolean;
  togglingTaskId: number | null;
  onSync: () => void;
  onToggleSelfCheck: (task: Task) => void;
}) {
  const [taskPage, setTaskPage] = useState(1);
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | 'Pending' | 'Completed'>('all');
  const [taskSearch, setTaskSearch] = useState('');

  // Newest problem first
  const sortedTasks = useMemo(
    () =>
      [...tasks].sort(
        (a, b) => new Date(b.created_at || b.assigned_date).getTime() - new Date(a.created_at || a.assigned_date).getTime()
      ),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = taskSearch.toLowerCase().trim();
    return sortedTasks.filter((t) => {
      if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
      return (
        !q ||
        [formatProblemTitle(t.problem_slug_or_id, t.platform), t.problem_slug_or_id, t.platform].some((text) =>
          (text || '').toLowerCase().includes(q)
        )
      );
    });
  }, [sortedTasks, taskStatusFilter, taskSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / TASKS_PER_PAGE));
  const safePage = Math.min(Math.max(1, taskPage), totalPages);
  const paginatedTasks = filteredTasks.slice((safePage - 1) * TASKS_PER_PAGE, safePage * TASKS_PER_PAGE);
  return (
    <div className="card card-in p-6 overflow-hidden flex flex-col" style={{ '--i': 2 } as React.CSSProperties}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-brand-100 dark:bg-brand-950/80 rounded-xl text-brand-600 dark:text-brand-300 shadow-sm shadow-brand-500/10">
            <Code2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100">My Assignments</h2>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
              {completedCount} of {tasks.length} solved
            </p>
          </div>
        </div>

        {tasks.filter(t => t.status === 'Pending').length > 0 && (
          <button
            onClick={onSync}
            disabled={syncing}
            className="btn-primary py-1.5 px-3.5 text-xs shadow-md shadow-brand-500/20"
          >
            {syncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : (
              <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
            )}
            {syncing ? 'Syncing...' : 'Sync Progress'}
          </button>
        )}
      </div>

      {tasks.length > 0 && <FreezeStatus streak={streak} hasPending={pendingCount > 0} />}

      {/* Filter & Search Bar for My Assignments */}
      {tasks.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
          <SegmentedControl
            ariaLabel="Filter by status"
            size="sm"
            className="self-start"
            activeClassName="text-brand-600 dark:text-white"
            value={taskStatusFilter}
            onChange={(key) => {
              setTaskStatusFilter(key);
              setTaskPage(1);
            }}
            items={[
              { key: 'all', label: `All (${tasks.length})` },
              { key: 'Pending', label: `Pending (${pendingCount})` },
              { key: 'Completed', label: `Solved (${completedCount})` },
            ]}
          />

          <div className="relative flex-1 sm:max-w-[200px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-surface-400" />
            <input
              type="text"
              value={taskSearch}
              onChange={(e) => {
                setTaskSearch(e.target.value);
                setTaskPage(1);
              }}
              placeholder="Filter problems…"
              className="input-field pl-8 pr-7 py-1.5 text-xs"
            />
            {taskSearch && (
              <button
                type="button"
                onClick={() => {
                  setTaskSearch('');
                  setTaskPage(1);
                }}
                aria-label="Clear problem filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-700 dark:hover:text-surface-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* LeetCode-style Problem Table */}
      <div className="border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden bg-white dark:bg-surface-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-100/80 dark:bg-surface-800/80 text-surface-600 dark:text-surface-300 font-semibold uppercase text-[11px] tracking-wider border-b border-surface-200 dark:border-surface-700">
              <tr>
                <th className="py-2.5 px-3 w-10 text-center">Status</th>
                <th className="py-2.5 px-4">Problem</th>
                <th className="py-2.5 px-3 w-20 text-center">Platform</th>
                <th className="py-2.5 px-3 w-24 text-right">Assigned</th>
                <th className="py-2.5 px-4 w-24 text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-200/80 dark:divide-surface-800">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-surface-500 dark:text-surface-400">
                    <Code2 className="w-8 h-8 text-surface-300 dark:text-surface-600 mx-auto mb-2" />
                    <p className="font-semibold text-surface-700 dark:text-surface-200 text-sm">
                      {tasks.length === 0 ? 'No assignments assigned yet' : 'No matching assignments'}
                    </p>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                      {tasks.length === 0
                        ? 'When your mentor assigns questions or videos, they will appear here.'
                        : 'Try clearing your search or status filter.'}
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task, i) => (
                  <tr key={task.id} style={{ '--i': i } as React.CSSProperties} className="row-in hover:bg-surface-50/90 dark:hover:bg-surface-850/75 transition-colors group">
                    {/* Solved / Unsolved Icon / Checkbox */}
                    <td className="py-3 px-3 text-center">
                      {task.platform === 'YouTube' || task.platform === 'CSES' ? (
                        <button
                          onClick={() => onToggleSelfCheck(task)}
                          disabled={togglingTaskId === task.id}
                          className="p-1 rounded-md hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          title={task.status === 'Completed' ? 'Click to uncheck' : 'Click to self-check'}
                        >
                          {togglingTaskId === task.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-brand-600 dark:text-brand-400" />
                          ) : task.status === 'Completed' ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Square className="w-4 h-4 text-surface-400 hover:text-emerald-500 dark:hover:text-emerald-400" />
                          )}
                        </button>
                      ) : task.status === 'Completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400 mx-auto" />
                      ) : (
                        <CircleDashed className="w-4 h-4 text-surface-300 dark:text-surface-600 mx-auto group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors" />
                      )}
                    </td>

                    {/* Problem / Video Title Link */}
                    <td className="py-3 px-4">
                      <ProblemLink task={task} />
                    </td>

                    {/* Platform Pill */}
                    <td className="py-3 px-3 text-center">
                      {task.platform === 'LeetCode' ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70">
                          LC
                        </span>
                      ) : task.platform === 'AtCoder' ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70">
                          AT
                        </span>
                      ) : task.platform === 'YouTube' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200/80 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70">
                          <Video className="w-3 h-3 text-red-600 dark:text-red-400" /> YT
                        </span>
                      ) : task.platform === 'CSES' ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70">
                          CSES
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70">
                          CF
                        </span>
                      )}
                    </td>

                    {/* Assigned Date */}
                    <td className="py-3 px-3 text-right text-xs text-surface-500 dark:text-surface-400 whitespace-nowrap tabular-nums">
                      {new Date(task.assigned_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                    </td>

                    {/* State Pill / Self-Check Action */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {task.platform === 'YouTube' || task.platform === 'CSES' ? (
                        <button
                          onClick={() => onToggleSelfCheck(task)}
                          disabled={togglingTaskId === task.id}
                          className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all ${
                            task.status === 'Completed'
                              ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800/70 dark:hover:bg-emerald-900/60'
                              : 'text-brand-700 bg-brand-50 border-brand-200 hover:bg-brand-100 dark:text-brand-300 dark:bg-brand-950/60 dark:border-brand-800/70 dark:hover:bg-brand-900/60 shadow-sm'
                          }`}
                          title={task.status === 'Completed' ? 'Click to mark as pending' : 'Click to self-check as completed'}
                        >
                          {togglingTaskId === task.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : task.status === 'Completed' ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <CheckSquare className="w-3 h-3 text-brand-600 dark:text-brand-400" />
                          )}
                          {task.status === 'Completed' ? 'Completed' : 'Self Check'}
                        </button>
                      ) : task.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800/70">
                          <CheckCircle className="w-3 h-3" /> Solved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-800/70">
                          <Clock className="w-3 h-3" /> Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

          <Pager page={safePage} pages={totalPages} perPage={TASKS_PER_PAGE} total={filteredTasks.length} noun="questions" onChange={setTaskPage} />
        </div>
      </div>
  );
}
