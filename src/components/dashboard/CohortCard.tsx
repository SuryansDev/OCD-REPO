'use client';

import type { UserProfile } from '@/lib/types';
import { UserPlus, Clock, AlertCircle, X } from 'lucide-react';

export default function CohortCard({ mentees, menteeStats, requestCount, accepting, onAcceptingChange, onSelect, onRemove }: {
  mentees: UserProfile[];
  menteeStats: Record<string, any>;
  requestCount: number;
  /** Undefined hides the switch: the database has no column for it yet. */
  accepting?: boolean;
  onAcceptingChange: (accepting: boolean) => void;
  onSelect: (mentee: UserProfile) => void;
  onRemove: (menteeId: string, menteeName: string) => void;
}) {
  return (
    <div className="card card-in p-6 overflow-hidden flex flex-col" style={{ '--i': 4 } as React.CSSProperties}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-purple-100 dark:bg-purple-950/80 rounded-xl text-purple-600 dark:text-purple-300 shadow-sm shadow-purple-500/10">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-surface-900 dark:text-surface-100">My Cohort</h3>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
              {mentees.length} {mentees.length === 1 ? 'mentee' : 'mentees'} enrolled
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
        {requestCount > 0 && (
          <a
            href="#incoming-requests"
            className="inline-flex items-center gap-1 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300 dark:bg-amber-950/80 dark:hover:bg-amber-900/80 dark:text-amber-200 dark:border-amber-700 px-2.5 py-1 rounded-full transition-colors animate-pulse"
            title="Click to view pending requests"
          >
            {requestCount} pending request{requestCount > 1 ? 's' : ''}
          </a>
        )}
        {accepting !== undefined && (
          <button
            type="button"
            role="switch"
            aria-checked={accepting}
            onClick={() => onAcceptingChange(!accepting)}
            title={accepting ? 'Students can send you requests' : 'Students see that you are not accepting mentees'}
            className="inline-flex items-center gap-2 py-1 rounded-lg text-xs font-semibold text-surface-600 dark:text-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Accepting requests
            <span aria-hidden="true" className={`relative h-5 w-[34px] rounded-full transition-colors duration-200 ${accepting ? 'bg-brand-600' : 'bg-surface-400 dark:bg-surface-600'}`}>
              <span className={`absolute left-[3px] top-[3px] h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${accepting ? 'translate-x-3.5' : ''}`} />
            </span>
          </button>
        )}
        </div>
      </div>

      {requestCount > 0 && (
        <div className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3 mb-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              You have <strong>{requestCount}</strong> prospective mentee request{requestCount > 1 ? 's' : ''}.
            </span>
          </div>
          <a
            href="#incoming-requests"
            className="font-bold text-amber-700 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-100 underline shrink-0 ml-2"
          >
            Review &rarr;
          </a>
        </div>
      )}

      {mentees.length === 0 ? (
        <div className="p-6 text-center text-surface-500 dark:text-surface-400 border border-dashed border-surface-200 dark:border-surface-800 rounded-xl">
          <UserPlus className="w-7 h-7 text-surface-300 dark:text-surface-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-surface-600 dark:text-surface-300">No mentees in your cohort yet</p>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">When students request you and you accept their request, they will appear here.</p>
        </div>
      ) : (
        <ul className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {mentees.map((m, i) => (
            <li
              key={m.id}
              onClick={() => onSelect(m)}
              style={{ '--i': Math.min(i, 8) } as React.CSSProperties}
              className="row-in flex items-center justify-between p-3.5 rounded-xl bg-surface-50/70 dark:bg-surface-850/70 border border-surface-200 dark:border-surface-800 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-brand-50/40 dark:hover:bg-brand-950/40 cursor-pointer transition-all group shadow-2xs"
            >
              <div className="min-w-0 pr-3">
                <div className="font-bold text-surface-900 dark:text-surface-100 group-hover:text-brand-700 dark:group-hover:text-brand-300 transition-colors text-sm truncate flex items-center gap-2">
                  <span>{m.full_name}</span>
                  {menteeStats[m.id]?.hasAlert && (
                    <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 px-1.5 py-0.2 rounded">
                      Inactive
                    </span>
                  )}
                </div>
                <div className="text-xs text-surface-500 dark:text-surface-400 truncate mt-0.5">
                  {m.email} • Year {m.year}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {/* Progress Stats Badge */}
                <div className="text-right">
                  <div className="text-xs font-bold text-surface-900 dark:text-surface-100">
                    <span className="text-emerald-600 dark:text-emerald-400 font-black">
                      {menteeStats[m.id]?.totalCompleted || 0}
                    </span>
                    <span className="text-surface-400 dark:text-surface-500 font-normal"> / </span>
                    <span>{menteeStats[m.id]?.totalAssigned || 0}</span>
                  </div>
                  <div className="text-[10px] text-surface-400 dark:text-surface-500 font-medium">
                    done
                  </div>
                </div>

                {menteeStats[m.id]?.hasAlert && (
                  <div className="bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400 p-1.5 rounded-lg" title="A task has waited over 48 hours, and none was done since">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(m.id, m.full_name);
                  }}
                  className="p-1.5 rounded-lg text-surface-300 dark:text-surface-600 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-all opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  title={`Remove ${m.full_name} from cohort`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
