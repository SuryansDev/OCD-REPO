'use client';

import { useMemo } from 'react';
import type { MentorOption, UserProfile } from '@/lib/types';
import { Clock } from 'lucide-react';
import MentorPicker from './MentorPicker';
import type { MentorRatings } from './mentors';

export default function RequestMentorCard({ users, leaderboard, mentors, pendingRequests, busyIds, onRequest, onCancel }: {
  users: MentorOption[];
  /** Where the ratings come from. */
  leaderboard: any[];
  mentors: UserProfile[];
  pendingRequests: any[];
  busyIds: ReadonlySet<number>;
  onRequest: (mentorId: string) => Promise<boolean>;
  onCancel: (requestId: number) => void;
}) {
  const available = useMemo(() => {
    const taken = new Set([...mentors.map((m) => m.id), ...pendingRequests.map((r) => r.mentor_id)]);
    return users.filter((u) => !taken.has(u.id));
  }, [users, mentors, pendingRequests]);
  const ratings = useMemo(
    () => new Map<string, MentorRatings>(leaderboard.map((e) => [e.user_id, { cf: e.cf_rating || 0, lc: e.lc_rating || 0 }])),
    [leaderboard]
  );

  return (
    <div className="card p-6 flex flex-col justify-between">
      <div>
        <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-1">Request a Mentor</h3>
        <p className="text-xs text-surface-500 dark:text-surface-400 mb-4">
          Requests go directly to the mentor to accept or decline.
        </p>

        {mentors.length > 0 && (
          <div className="mb-4 rounded-lg border border-purple-100 dark:border-purple-900/60 bg-purple-50/60 dark:bg-purple-950/40 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-purple-700 dark:text-purple-300 mb-2">Your mentors</p>
            <ul className="flex flex-wrap gap-2">
              {mentors.map((mentor) => (
                <li key={mentor.id} className="rounded-full bg-white dark:bg-surface-800 border border-purple-100 dark:border-purple-900/60 px-3 py-1 text-xs font-medium text-surface-800 dark:text-surface-200">
                  {mentor.full_name}
                </li>
              ))}
            </ul>
          </div>
        )}

        <MentorPicker mentors={available} ratings={ratings} onRequest={onRequest} />

        {pendingRequests.length > 0 && (
          <div className="mt-4 pt-4 border-t border-surface-100 dark:border-surface-800">
            <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase mb-2">Pending Requests</p>
            <ul className="space-y-2">
              {pendingRequests.map(r => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-sm text-surface-600 dark:text-surface-300 bg-surface-50 dark:bg-surface-850 p-2.5 rounded-lg border border-surface-200 dark:border-surface-800">
                  <div className="flex items-center gap-2 truncate pr-2">
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="truncate">
                      Waiting for <span className="font-semibold text-surface-900 dark:text-surface-100">{r.mentor?.full_name || 'mentor'}</span> to accept your request
                    </span>
                  </div>
                  <button
                    onClick={() => onCancel(r.id)}
                    disabled={busyIds.has(r.id)}
                    className="text-xs text-red-600 hover:text-red-700 font-semibold px-2 py-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0 disabled:opacity-50"
                    title="Cancel request"
                  >
                    {busyIds.has(r.id) ? 'Cancelling...' : 'Cancel'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
