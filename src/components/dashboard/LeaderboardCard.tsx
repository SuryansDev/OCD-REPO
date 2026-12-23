'use client';

import Link from 'next/link';
import type { DashboardCacheData } from '@/lib/dashboardCache';
import { getCFRatingTier, getLeaderboardTier, RatingColoredName, useRatingColorPreference } from '@/lib/ratingColors';
import type { UserProfile } from '@/lib/types';
import { Search, Trophy, X } from 'lucide-react';
import ContestBanner from './ContestBanner';
import LeaderboardTable from './LeaderboardTable';
import { useLeaderboard } from './useLeaderboard';
import WeeklyBanner from './WeeklyBanner';

const TABS = [
  { key: 'streak', label: '🔥 Streak' },
  { key: 'week', label: '⚡ This Week' },
  { key: 'lc_rating', label: 'LC Rating' },
  { key: 'cf_rating', label: 'CF Rating' },
  { key: 'total_solved', label: 'Total Solved' },
  { key: 'lc_contest', label: 'LC Contest' },
  { key: 'cf_contest', label: 'CF Contest' },
] as const;

export default function LeaderboardCard({ entries, latestContests, week, profile }: {
  entries: any[];
  latestContests: DashboardCacheData['latestContests'];
  week: DashboardCacheData['week'];
  profile: UserProfile | null;
}) {
  const board = useLeaderboard(entries, latestContests, profile?.id);
  const { tab, setTab, year, setYear, search, setSearch, total, myEntry, myRank } = board;
  const [showRatingColors] = useRatingColorPreference();
  const isStaff = profile?.role === 'admin' || profile?.role === 'common_mentor';
  const lastSynced = Math.max(0, ...entries.map((e) => (e.synced_at ? Date.parse(e.synced_at) : 0)));

  return (
    <div className="card p-6 overflow-hidden flex flex-col animate-fade-in shadow-sm hover:shadow-md transition-all" style={{ animationDelay: '0.2s' }}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-100 dark:bg-amber-950/80 rounded-xl text-amber-600 dark:text-amber-400 shadow-sm shadow-amber-500/10">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100">Leaderboard</h2>
            <p className="text-xs text-surface-400 mt-0.5">
              {total} participants ranked {year !== 'all' ? `• Year ${year}` : ''}
            </p>
          </div>
        </div>

        {/* Academic Year Filter Pills */}
        <div className="inline-flex items-center gap-1 bg-surface-100/80 dark:bg-surface-850/80 p-1 rounded-xl border border-surface-200/80 dark:border-surface-700/80 self-start sm:self-auto">
          <span className="text-[10px] font-bold text-surface-400 uppercase px-1.5 hidden md:inline">Year:</span>
          {([
            { key: 'all', label: 'All', title: 'All Years' },
            { key: '1', label: '1', title: '1st Year' },
            { key: '2', label: '2', title: '2nd Year' },
            { key: '3', label: '3', title: '3rd Year' },
            { key: '4', label: '4', title: '4th Year' },
            { key: 'Alumni', label: '🎓', title: 'Alumni' },
          ] as const).map(f => (
            <button
              key={f.key}
              onClick={() => setYear(f.key)}
              title={f.title}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${year === f.key
                ? 'bg-white dark:bg-surface-700 text-surface-900 dark:text-surface-100 shadow-xs border border-surface-200 dark:border-surface-600 font-extrabold'
                : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-200/60 dark:hover:bg-surface-800'
                }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Leaderboard Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none mb-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${tab === t.key
              ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
              : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-700'
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'week' && <WeeklyBanner week={week} />}
      {tab === 'lc_contest' && <ContestBanner platform="lc" contest={board.lc} />}
      {tab === 'cf_contest' && <ContestBanner platform="cf" contest={board.cf} />}

      {/* Quick Participant Search */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-surface-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
          placeholder={isStaff ? 'Search participant by name or roll number…' : 'Search participant by name…'}
          className="input-field pl-9 pr-8 py-1.5 text-xs"
        />
        {search && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
            }}
            aria-label="Clear participant search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-700 dark:hover:text-surface-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* PINNED USER STANDING CARD (Always at top so you never have to find your rank) */}
      {myEntry ? (
        <div className="bg-gradient-to-r from-brand-50 via-indigo-50/70 to-purple-50 dark:from-brand-950/60 dark:via-indigo-950/40 dark:to-purple-950/50 border border-brand-200/90 dark:border-brand-800/80 rounded-2xl p-3.5 mb-3 shadow-xs flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center font-black text-sm shadow-md shadow-brand-500/25 shrink-0">
              {myRank === 1 ? '🥇' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : `#${myRank}`}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider bg-brand-600 text-white px-1.5 py-0.5 rounded-md">
                  YOUR RANKING {year !== 'all' ? `(YEAR ${year})` : ''}
                </span>
                <span className="text-xs font-semibold text-surface-500 dark:text-surface-400">Year {myEntry.user?.year === 'Alumni' ? '🎓' : myEntry.user?.year}</span>
              </div>
              <p className="font-bold text-sm truncate">
                <Link 
                  href={`/profile?id=${myEntry.user_id}`}
                  className="hover:underline transition-colors cursor-pointer"
                  title={`${myEntry.user?.full_name} • ${getLeaderboardTier(tab, myEntry).label}${getLeaderboardTier(tab, myEntry).rating ? ` (${getLeaderboardTier(tab, myEntry).rating})` : ''}`}
                >
                  <RatingColoredName
                    name={myEntry.user?.full_name || ''}
                    tier={getLeaderboardTier(tab, myEntry)}
                    enabled={showRatingColors}
                  />
                </Link>
              </p>
            </div>
          </div>

          <div className="text-right shrink-0 bg-white/90 dark:bg-surface-850/90 backdrop-blur-sm border border-brand-200/80 dark:border-brand-800/80 rounded-xl px-3 py-1.5 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
              {tab === 'streak' && 'Streak'}
              {tab === 'week' && 'This week'}
              {tab === 'lc_rating' && 'LC Rating'}
              {tab === 'cf_rating' && 'CF Rating'}
              {tab === 'total_solved' && 'Solved'}
              {tab === 'lc_contest' && 'Rank'}
              {tab === 'cf_contest' && 'Rank'}
            </div>
            <div className="text-base font-black text-brand-700 dark:text-brand-300">
              {tab === 'streak' && (
                <span className="text-orange-600 dark:text-orange-400 flex items-center justify-end gap-1">
                  {myEntry.current_streak || 0} 🔥
                </span>
              )}
              {tab === 'week' && <span className="tabular-nums">{myEntry.week.solved} solved</span>}
              {tab === 'lc_rating' && (
                <span className="text-amber-600 dark:text-amber-400">
                  {myEntry.lc_rating ? Math.round(myEntry.lc_rating) : '—'}
                </span>
              )}
              {tab === 'cf_rating' && (
                <span className={showRatingColors ? getCFRatingTier(myEntry.cf_rating).colorClass : 'text-surface-900 dark:text-surface-100'}>
                  {myEntry.cf_rating || '—'}
                </span>
              )}
              {tab === 'total_solved' && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  {(myEntry.lc_total_solved || 0) + (myEntry.cf_total_solved || 0)}
                </span>
              )}
              {tab === 'lc_contest' && (
                <span className="text-amber-600 dark:text-amber-400">
                  {myEntry.lc_latest_contest_rank ? `#${myEntry.lc_latest_contest_rank.toLocaleString()}` : '—'}
                </span>
              )}
              {tab === 'cf_contest' && (
                <span className="text-blue-600 dark:text-blue-400">
                  {myEntry.cf_latest_contest_rank ? `#${myEntry.cf_latest_contest_rank.toLocaleString()}` : '—'}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 rounded-xl p-2.5 mb-3 text-xs text-surface-500 dark:text-surface-400 flex items-center justify-between">
          <span className="font-medium">
            {tab === 'week' && profile?.role !== 'admin' && (year === 'all' || year === profile?.year)
              ? 'Solve one assigned problem to get on this week’s board'
              : year !== 'all'
              ? `Your Ranking: You are in Year ${profile?.year || 'N/A'} (Filtered: Year ${year})`
              : profile?.role === 'admin'
                ? 'Admin Account: Admins are excluded from public student rankings'
                : 'Your Ranking: Not yet ranked in this category'}
          </span>
          <span className="text-surface-400 text-[11px]">—</span>
        </div>
      )}

      <LeaderboardTable board={board} viewerId={profile?.id} showRatingColors={showRatingColors} lastSynced={lastSynced} />
    </div>
  );
}
