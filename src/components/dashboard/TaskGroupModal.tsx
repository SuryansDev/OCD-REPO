'use client';

import { useEscapeKey } from './useEscapeKey';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import { X, ExternalLink } from 'lucide-react';

export default function TaskGroupModal({ group, onClose }: { group: any; onClose: () => void }) {
  useEscapeKey(onClose);
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Progress on ${formatProblemTitle(group.problem_slug_or_id, group.platform)}`}
        className="bg-white dark:bg-surface-900 rounded-2xl shadow-2xl border border-surface-200 dark:border-surface-800 w-full max-w-lg overflow-hidden animate-scale-in"
      >
        <div className="p-5 border-b border-surface-100 dark:border-surface-800 flex justify-between items-center bg-surface-50 dark:bg-surface-850">
          <div>
            <a
              href={getTaskLink(group)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-xl font-bold text-brand-600 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 transition-colors w-fit group"
            >
              {formatProblemTitle(group.problem_slug_or_id, group.platform)}
              <ExternalLink className="w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </a>
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 mt-1 uppercase tracking-wider">{group.platform} • Assigned {new Date(group.assigned_date).toLocaleDateString(undefined, { timeZone: 'UTC' })}</p>
          </div>
          <button type="button" onClick={onClose} autoFocus aria-label="Close" className="p-2 text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 hover:bg-surface-200 dark:hover:bg-surface-800 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-4 border border-surface-100 dark:border-surface-800 text-center">
              <div className="text-2xl font-black text-surface-900 dark:text-surface-100 tabular-nums">{group.tasks.length}</div>
              <div className="text-[10px] font-bold text-surface-500 dark:text-surface-400 uppercase mt-1">Total Assigned</div>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/40 rounded-xl p-4 border border-emerald-100 dark:border-emerald-800/60 text-center">
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{group.tasks.filter((t: any) => t.status === 'Completed').length}</div>
              <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase mt-1">Completed</div>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/40 rounded-xl p-4 border border-amber-100 dark:border-amber-800/60 text-center">
              <div className="text-2xl font-black text-amber-700 dark:text-amber-300 tabular-nums">{group.tasks.filter((t: any) => t.status !== 'Completed').length}</div>
              <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase mt-1">Pending</div>
            </div>
          </div>

          <h4 className="text-sm font-bold text-surface-900 dark:text-surface-100 mb-3 border-b border-surface-100 dark:border-surface-800 pb-2">Mentees Still Pending</h4>
          <ul className="space-y-2 max-h-60 overflow-y-auto pr-2">
            {Array.from(new Map(
              group.tasks
                .filter((t: any) => t.status !== 'Completed')
                .map((t: any) => [t.assigned_to || t.assignee?.id || t.id, t])
            ).values()).map((t: any) => (
              <li key={t.id} className="flex items-center justify-between p-3 rounded-lg bg-surface-50 dark:bg-surface-850 border border-surface-200/70 dark:border-surface-800 text-sm">
                <span className="font-medium text-surface-900 dark:text-surface-100">{t.assignee?.full_name || 'Former member'}</span>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/80 border border-amber-200/70 dark:border-amber-800/60 px-2 py-0.5 rounded-md">Pending</span>
              </li>
            ))}
            {group.tasks.filter((t: any) => t.status !== 'Completed').length === 0 && (
              <p className="text-sm text-surface-500 dark:text-surface-400 italic text-center py-4">Everyone has completed this task!</p>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
