'use client';

import PlatformBadge from '@/components/PlatformBadge';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import type { UserProfile } from '@/lib/types';
import { useEscapeKey } from './useEscapeKey';
import { CheckCircle, Clock, AlertCircle, X, ExternalLink } from 'lucide-react';

export default function MenteeModal({ mentee, stats, viewerId, onClose }: {
  mentee: UserProfile;
  stats: any;
  viewerId?: string;
  onClose: () => void;
}) {
  useEscapeKey(onClose);
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 animate-fade-in backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-surface-900 rounded-2xl shadow-2xl border border-surface-200 dark:border-surface-800 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-scale-in"
      >
        {/* Modal Header */}
        <div className="p-5 border-b border-surface-100 dark:border-surface-800 flex justify-between items-start bg-surface-50 dark:bg-surface-850 shrink-0">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 truncate">{mentee.full_name}</h3>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-brand-100 dark:bg-brand-950/80 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 px-2 py-0.5 rounded-full shrink-0">
                Mentee Progress
              </span>
            </div>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 mt-1 truncate">
              {mentee.email} • Year {mentee.year}{mentee.branch ? ` • ${mentee.branch}` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 hover:bg-surface-200 dark:hover:bg-surface-800 rounded-lg transition-colors -mt-1 -mr-1 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {stats?.hasAlert && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-800 dark:text-red-300 p-3.5 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
              <div>
                <div className="font-bold text-sm">Inactivity Alert</div>
                <div className="text-xs mt-1 leading-relaxed">
                  A task has been waiting for more than 48 hours, and none was completed in that time.
                </div>
              </div>
            </div>
          )}

          {/* Progress Summary Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3.5 border border-surface-100 dark:border-surface-800 text-center">
              <div className="text-2xl font-black text-surface-900 dark:text-surface-100">
                {stats?.totalAssigned || 0}
              </div>
              <div className="text-[11px] font-bold text-surface-500 dark:text-surface-400 uppercase mt-1">
                Total Assigned
              </div>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/40 rounded-xl p-3.5 border border-emerald-100 dark:border-emerald-800/60 text-center">
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                {stats?.totalCompleted || 0}
              </div>
              <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase mt-1">
                Completed
              </div>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3.5 border border-amber-100 dark:border-amber-800/60 text-center">
              <div className="text-2xl font-black text-amber-700 dark:text-amber-300">
                {Math.max(0, (stats?.totalAssigned || 0) - (stats?.totalCompleted || 0))}
              </div>
              <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase mt-1">
                Pending
              </div>
            </div>
          </div>

          {/* Completion Progress Bar */}
          {(() => {
            const total = stats?.totalAssigned || 0;
            const completed = stats?.totalCompleted || 0;
            const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
            return (
              <div>
                <div className="flex justify-between items-center text-xs font-bold mb-1.5 text-surface-700 dark:text-surface-300">
                  <span>Overall Progress</span>
                  <span className="text-brand-600 dark:text-brand-400">{pct}% ({completed}/{total})</span>
                </div>
                <div className="w-full h-2.5 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-brand-500 rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Detailed Tasks List */}
          <div>
            <div className="flex items-center justify-between mb-3 border-b border-surface-100 dark:border-surface-800 pb-2">
              <h4 className="text-xs font-bold text-surface-900 dark:text-surface-100 uppercase tracking-wider">
                Assigned Problems ({stats?.tasks?.length || 0})
              </h4>
              <span className="text-[10px] text-surface-400 font-medium">All mentors &amp; common mentors</span>
            </div>

            {(!stats?.tasks || stats?.tasks.length === 0) ? (
              <div className="p-6 text-center text-xs text-surface-400 border border-dashed border-surface-200 dark:border-surface-800 rounded-xl">
                No tasks assigned to this student yet.
              </div>
            ) : (
              <ul className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {stats?.tasks.map((task: any) => {
                  const isCompleted = task.status === 'Completed';
                  const isAssignedByMe = task.assigned_by === viewerId;
                  const isCommonMentorAssigner = task.assigner?.role === 'common_mentor';

                  return (
                    <li
                      key={task.id}
                      className="p-3 rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <PlatformBadge platform={task.platform} />
                          <span className="text-[10px] text-surface-400 font-medium">
                            {task.assigned_date}
                          </span>
                          {isAssignedByMe ? (
                            <span className="text-[10px] font-bold bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 px-1.5 py-0.2 rounded border border-brand-200 dark:border-brand-800">
                              You
                            </span>
                          ) : isCommonMentorAssigner ? (
                            <span className="text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 px-1.5 py-0.2 rounded border border-purple-200 dark:border-purple-800">
                              Common Mentor
                            </span>
                          ) : task.assigner?.full_name ? (
                            <span className="text-[10px] font-medium text-surface-500 dark:text-surface-400 bg-surface-100 dark:bg-surface-800 px-1.5 py-0.2 rounded">
                              by {task.assigner.full_name}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-surface-900 dark:text-surface-100 truncate">
                            {formatProblemTitle(task.problem_slug_or_id, task.platform)}
                          </span>
                          <a
                            href={getTaskLink(task)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors shrink-0"
                            title="Open Problem Link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle className="w-3.5 h-3.5" /> Done
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                            <Clock className="w-3.5 h-3.5" /> Pending
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
