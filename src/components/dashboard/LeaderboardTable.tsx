'use client';

import Link from 'next/link';
import { getCFRatingTier, getLeaderboardTier, RatingColoredName } from '@/lib/ratingColors';
import { Trophy } from 'lucide-react';
import Pager from './Pager';
import { LEADERBOARD_PER_PAGE, type useLeaderboard } from './useLeaderboard';

export default function LeaderboardTable({ board, viewerId, showRatingColors, lastSynced }: {
  board: ReturnType<typeof useLeaderboard>;
  viewerId?: string;
  showRatingColors: boolean;
  lastSynced: number;
}) {
  const { tab, year, search, page, pages, setPage, filteredCount, rows } = board;

  return (
    <div className="border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden bg-white dark:bg-surface-900">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-100/80 dark:bg-surface-800/80 text-surface-600 dark:text-surface-300 font-semibold uppercase text-[11px] tracking-wider border-b border-surface-200 dark:border-surface-700">
            <tr>
              <th className="py-2.5 px-3 w-10 text-center">#</th>
              <th className="py-2.5 px-3">Name</th>
              <th className="py-2.5 px-2 w-12 text-center">Year</th>
              {tab === 'streak' && (
                <>
                  <th className="py-2.5 px-3 text-right">Streak</th>
                  <th className="py-2.5 px-3 text-right">Max</th>
                </>
              )}
              {tab === 'week' && (
                <>
                  <th className="py-2.5 px-3 text-right">Solved</th>
                  <th className="py-2.5 px-3 text-right">Days</th>
                </>
              )}
              {tab === 'lc_rating' && (
                <th className="py-2.5 px-3 text-right">LC Rating</th>
              )}
              {tab === 'cf_rating' && (
                <>
                  <th className="py-2.5 px-3 text-right">CF Rating</th>
                  <th className="py-2.5 px-3 text-right">Max</th>
                </>
              )}
              {tab === 'total_solved' && (
                <>
                  <th className="py-2.5 px-2 text-right">LC</th>
                  <th className="py-2.5 px-2 text-right">CF</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </>
              )}
              {tab === 'lc_contest' && (
                <>
                  <th className="py-2.5 px-3">Contest</th>
                  <th className="py-2.5 px-3 text-right">Rank</th>
                  <th className="py-2.5 px-3 text-right">Solved</th>
                </>
              )}
              {tab === 'cf_contest' && (
                <>
                  <th className="py-2.5 px-3">Contest</th>
                  <th className="py-2.5 px-3 text-right">Rank</th>
                  <th className="py-2.5 px-3 text-right">Rating</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-200/80 dark:divide-surface-800">
            {filteredCount === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-surface-500 dark:text-surface-400">
                  <Trophy className="w-8 h-8 text-surface-300 dark:text-surface-600 mx-auto mb-2" />
                  <p className="font-semibold text-surface-700 dark:text-surface-200 text-sm">
                    {search.trim() ? 'No matching participants' : tab === 'week' ? 'The board is wide open' : 'No leaderboard data found'}
                  </p>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                    {search.trim()
                      ? `No participants matched "${search.trim()}".`
                      : tab === 'week'
                        ? 'Nobody has solved an assigned problem this week yet. Be the first!'
                      : year !== 'all'
                        ? `No participants found from Year ${year} for this category.`
                        : tab === 'lc_contest' || tab === 'cf_contest'
                          ? 'No participants in this contest yet.'
                          : 'Rankings will appear once synced.'}
                  </p>
                </td>
              </tr>
            ) : (
              rows.map(({ entry, rank }, i) => {
                const actualRank = rank - 1;
                const isMe = entry.user_id === viewerId;
                const tier = getLeaderboardTier(tab, entry);
                const cfTier = getCFRatingTier(entry.cf_rating);
                const cfMaxTier = getCFRatingTier(entry.cf_max_rating);

                return (
                  <tr
                    key={`${tab}-${entry.user_id}`}
                    style={{ '--i': i } as React.CSSProperties}
                    className={`row-in hover:bg-surface-50 dark:hover:bg-surface-850/60 transition-colors ${isMe ? 'bg-brand-50/50 dark:bg-brand-950/40 font-semibold' : ''}`}
                  >
                    <td className="py-2.5 px-3 text-center text-xs">
                      {actualRank === 0 ? '🥇' : actualRank === 1 ? '🥈' : actualRank === 2 ? '🥉' : (
                        <span className="text-surface-400 dark:text-surface-500 font-bold">{actualRank + 1}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium truncate max-w-[140px]">
                      <Link
                        href={`/profile?id=${entry.user_id}`}
                        className="hover:underline transition-colors inline-block max-w-[110px] truncate align-middle cursor-pointer"
                        title={`${entry.user?.full_name} • ${tier.label}${tier.rating ? ` (${tier.rating})` : ''}`}
                      >
                        <RatingColoredName
                          name={entry.user?.full_name || 'Anonymous'}
                          tier={tier}
                          enabled={showRatingColors}
                        />
                      </Link>
                      {isMe && (
                        <span className="ml-1.5 text-[9px] font-bold bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 px-1 py-0.2 rounded align-middle">YOU</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-center text-xs text-surface-500 dark:text-surface-400">
                      {entry.user?.year === 'Alumni' ? '🎓' : entry.user?.year}
                    </td>

                    {tab === 'streak' && (
                      <>
                        <td className="py-2.5 px-3 text-right">
                          <span className={`font-bold ${(entry.current_streak || 0) > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-surface-400'}`}>
                            {entry.current_streak || 0} {(entry.current_streak || 0) > 0 ? '🔥' : ''}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-surface-400 text-xs">
                          {entry.max_streak || 0}
                        </td>
                      </>
                    )}

                    {tab === 'week' && (
                      <>
                        <td className="py-2.5 px-3 text-right font-black text-brand-600 dark:text-brand-300 tabular-nums">
                          {entry.week.solved}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-surface-400 text-xs tabular-nums" title="Days with at least one solve">
                          {entry.week.days}/7
                        </td>
                      </>
                    )}

                    {tab === 'lc_rating' && (
                      <td className="py-2.5 px-3 text-right font-bold text-amber-600 dark:text-amber-400">
                        {entry.lc_rating ? Math.round(entry.lc_rating) : '—'}
                      </td>
                    )}

                    {tab === 'cf_rating' && (
                      <>
                        <td className="py-2.5 px-3 text-right font-bold">
                          <span
                            className={showRatingColors ? cfTier.colorClass : 'text-surface-900 dark:text-surface-100'}
                            title={cfTier.label}
                          >
                            {entry.cf_rating || '—'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-surface-400 text-xs">
                          <span
                            className={showRatingColors ? cfMaxTier.colorClass : 'text-surface-400 dark:text-surface-500'}
                            title={`Max: ${cfMaxTier.label}`}
                          >
                            {entry.cf_max_rating || '—'}
                          </span>
                        </td>
                      </>
                    )}

                    {tab === 'total_solved' && (
                      <>
                        <td className="py-2.5 px-2 text-right font-semibold text-amber-600 dark:text-amber-400 text-xs">
                          {entry.lc_total_solved || 0}
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-blue-600 dark:text-blue-400 text-xs">
                          {entry.cf_total_solved || 0}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-emerald-600 dark:text-emerald-400">
                          {(entry.lc_total_solved || 0) + (entry.cf_total_solved || 0)}
                        </td>
                      </>
                    )}

                    {tab === 'lc_contest' && (
                      <>
                        <td className="py-2.5 px-3 text-xs text-surface-600 dark:text-surface-300 max-w-[120px] truncate" title={entry.lc_latest_contest_name}>
                          {entry.lc_latest_contest_name || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-amber-600 dark:text-amber-400 text-xs">
                          {entry.lc_latest_contest_rank?.toLocaleString() || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                          {entry.lc_latest_contest_solved ?? '—'}
                        </td>
                      </>
                    )}

                    {tab === 'cf_contest' && (
                      <>
                        <td className="py-2.5 px-3 text-xs text-surface-600 dark:text-surface-300 max-w-[120px] truncate" title={entry.cf_latest_contest_name}>
                          {entry.cf_latest_contest_name || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-blue-600 dark:text-blue-400 text-xs">
                          {entry.cf_latest_contest_rank?.toLocaleString() || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                          {entry.cf_latest_contest_rating || '—'}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Pager page={page} pages={pages} perPage={LEADERBOARD_PER_PAGE} total={filteredCount} noun="participants" onChange={setPage} />

      {lastSynced > 0 && (
        <div className="px-4 py-2 bg-surface-50/50 dark:bg-surface-850/50 text-[11px] text-surface-400 dark:text-surface-500 border-t border-surface-100 dark:border-surface-800">
          Last synced: {new Date(lastSynced).toLocaleString()}
        </div>
      )}
    </div>
  );
}
