'use client';

import Link from 'next/link';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, getAtCoderProfileUrl, getCodeforcesProfileUrl, getLeetCodeProfileUrl } from '@/lib/handles';
import { Loader2, UserPlus, X, ExternalLink, Check } from 'lucide-react';

export default function IncomingRequests({ requests, busyIds, onAccept, onDecline }: {
  requests: any[];
  busyIds: ReadonlySet<number>;
  onAccept: (requestId: number, menteeId: string, menteeName: string) => void;
  onDecline: (requestId: number, menteeName: string) => void;
}) {
  return (
    <div id="incoming-requests" className="card p-6 border-amber-300 dark:border-amber-800/80 border-2 bg-gradient-to-r from-amber-50/60 via-white to-amber-50/30 dark:from-amber-950/40 dark:via-surface-900 dark:to-amber-950/20 mb-8 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5 pb-3 border-b border-amber-200 dark:border-amber-800/80">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-100 dark:bg-amber-950/80 rounded-xl text-amber-700 dark:text-amber-300 shadow-xs">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
              Incoming Mentorship Requests
              <span className="bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 text-xs font-black px-2.5 py-0.5 rounded-full border border-amber-300 dark:border-amber-700">
                {requests.length} pending
              </span>
            </h3>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
              Students who want you as their mentor. Review their details and accept or decline.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {requests.map((req) => {
          const m = req.mentee;
          const cfUrl = getCodeforcesProfileUrl(m?.cf_handle);
          const atUrl = getAtCoderProfileUrl(m?.atcoder_handle);
          const lcUrl = getLeetCodeProfileUrl(m?.lc_handle);
          const isActioning = busyIds.has(req.id);

          return (
            <div
              key={req.id}
              className="bg-white dark:bg-surface-850 rounded-xl border border-surface-200 dark:border-surface-700 p-4 flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-bold text-surface-900 dark:text-surface-100 text-base leading-snug truncate">
                      <Link
                        href={`/profile?id=${m?.id || req.mentee_id}`}
                        className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline transition-colors"
                        title="View student profile"
                      >
                        {m?.full_name || 'Prospective Mentee'}
                      </Link>
                    </h4>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                      {m?.year === 'Alumni' ? 'Alumni' : `Year ${m?.year || 'N/A'}`}{m?.branch ? ` • ${m.branch}` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0">
                    Pending
                  </span>
                </div>

                <div className="text-xs text-surface-500 dark:text-surface-400 mt-2 truncate">
                  {m?.email}
                </div>
                {m?.roll_number && (
                  <div className="text-[11px] text-surface-400 mt-0.5">
                    Roll: <span className="font-mono">{m.roll_number}</span>
                  </div>
                )}

                {/* Coding Profile Badges */}
                <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-surface-100 dark:border-surface-800">
                  {lcUrl ? (
                    <a
                      href={lcUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 px-2 py-1 rounded-md border border-amber-200 dark:border-amber-800/80 transition-colors"
                      title={`LeetCode: ${cleanLeetCodeHandle(m?.lc_handle)}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                      LC: {cleanLeetCodeHandle(m?.lc_handle)}
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                  ) : (
                    <span className="text-[11px] text-surface-400 italic">No LC handle</span>
                  )}

                  {cfUrl ? (
                    <a
                      href={cfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-2 py-1 rounded-md border border-blue-200 dark:border-blue-800/80 transition-colors"
                      title={`Codeforces: ${cleanCodeforcesHandle(m?.cf_handle)}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      CF: {cleanCodeforcesHandle(m?.cf_handle)}
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                  ) : (
                    <span className="text-[11px] text-surface-400 italic">No CF handle</span>
                  )}

                  {/* Optional, so a missing one is not mentioned */}
                  {atUrl && (
                    <a
                      href={atUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 px-2 py-1 rounded-md border border-violet-200 dark:border-violet-800/80 transition-colors"
                      title={`AtCoder: ${cleanAtCoderHandle(m?.atcoder_handle)}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-500"></span>
                      AT: {cleanAtCoderHandle(m?.atcoder_handle)}
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                  )}
                </div>
              </div>

              {/* Accept & Decline Buttons */}
              <div className="flex items-center gap-2 mt-4 pt-3 border-t border-surface-100 dark:border-surface-800">
                <button
                  onClick={() => onAccept(req.id, req.mentee_id, m?.full_name || 'student')}
                  disabled={isActioning}
                  className="flex-1 py-1.5 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-50"
                >
                  {isActioning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Accept
                </button>
                <button
                  onClick={() => onDecline(req.id, m?.full_name || 'student')}
                  disabled={isActioning}
                  className="btn-secondary py-1.5 px-3 text-xs text-surface-600 dark:text-surface-300 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800/80 hover:bg-red-50 dark:hover:bg-red-950/40 font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  Decline
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
