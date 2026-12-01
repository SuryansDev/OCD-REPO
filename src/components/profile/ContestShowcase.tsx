'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  computeRatingSeriesStats,
  formatShortDateLabel,
  mergeContestHistory,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
} from '@/lib/profileAnalytics';
import { getCFRatingTier, getLCRatingTier } from '@/lib/ratingColors';
import PlatformLogo from '@/components/PlatformLogo';
import {
  Trophy,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Award,
} from 'lucide-react';

interface ContestShowcaseProps {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
}

const PAGE_SIZE = 8;

function formatFinishTime(seconds: number | null | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return hrs > 0 ? `${hrs}h ${remMins}m` : `${remMins}m`;
}

export default function ContestShowcase({ codeforces, leetcode }: ContestShowcaseProps) {
  const [platformFilter, setPlatformFilter] = useState<'all' | 'Codeforces' | 'LeetCode'>('all');
  const [page, setPage] = useState(1);

  const allContests = useMemo(
    () => mergeContestHistory(codeforces.ratingHistory, leetcode.ratingHistory),
    [codeforces.ratingHistory, leetcode.ratingHistory]
  );

  const contestSummary = useMemo(() => {
    const cfStats = computeRatingSeriesStats(codeforces.ratingHistory);
    const lcStats = computeRatingSeriesStats(leetcode.ratingHistory);
    const withDeltas = allContests.filter((c) => c.delta !== null);
    const positiveCount = withDeltas.filter((c) => (c.delta ?? 0) >= 0).length;
    const positiveRate =
      withDeltas.length > 0 ? Math.round((positiveCount / withDeltas.length) * 100) : null;

    const bestGainCandidates = [
      cfStats.bestGain !== null
        ? { delta: cfStats.bestGain, contest: cfStats.bestGainContestName, platform: 'CF' }
        : null,
      lcStats.bestGain !== null
        ? { delta: lcStats.bestGain, contest: lcStats.bestGainContestName, platform: 'LC' }
        : null,
    ].filter(Boolean) as Array<{ delta: number; contest: string | null; platform: string }>;

    const topGain =
      bestGainCandidates.length > 0
        ? bestGainCandidates.sort((a, b) => b.delta - a.delta)[0]
        : null;

    return {
      totalRounds: allContests.length,
      cfRounds: codeforces.ratingHistory.length,
      lcRounds: leetcode.ratingHistory.length,
      positiveCount,
      deltaSampleSize: withDeltas.length,
      positiveRate,
      topGain,
      cfBestRank: cfStats.bestRank,
      cfPeak: codeforces.maxRating ?? cfStats.peakRating,
      lcBestRank: lcStats.bestRank,
      lcPeak: leetcode.maxContestRating ?? lcStats.peakRating,
    };
  }, [allContests, codeforces, leetcode]);

  const filteredContests = useMemo(() => {
    if (platformFilter === 'all') return allContests;
    return allContests.filter((c) => c.platform === platformFilter);
  }, [allContests, platformFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredContests.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedContests = filteredContests.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const cfLatest = codeforces.latestContest;
  const lcLatest = leetcode.latestContest;

  return (
    <div className="card p-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/70">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
              Contest Performance &amp; History
            </h2>
            <p className="text-xs text-surface-500 dark:text-surface-400">
              Latest contest standings, global percentiles, and round-by-round rating deltas
            </p>
          </div>
        </div>

        <Link
          href="/contests"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-100 dark:bg-surface-850 hover:bg-surface-200 dark:hover:bg-surface-800 text-surface-700 dark:text-surface-200 border border-surface-200 dark:border-surface-700 transition-colors self-start sm:self-auto"
        >
          <CalendarDays className="w-3.5 h-3.5 text-brand-500" />
          Upcoming Contest Calendar
        </Link>
      </div>

      {/* Contest Milestones Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            Total Rated Rounds
          </div>
          <div className="text-xl font-black text-surface-900 dark:text-surface-100 mt-0.5 tabular-nums">
            {contestSummary.totalRounds}
          </div>
          <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
            CF {contestSummary.cfRounds} · LC {contestSummary.lcRounds}
          </div>
        </div>

        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            Positive Rating Rate
          </div>
          <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
            {contestSummary.positiveRate !== null ? `${contestSummary.positiveRate}%` : '—'}
          </div>
          <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
            {contestSummary.deltaSampleSize > 0
              ? `${contestSummary.positiveCount}/${contestSummary.deltaSampleSize} non-negative`
              : 'No rating deltas yet'}
          </div>
        </div>

        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            Codeforces Peak
          </div>
          <div className="text-xl font-black text-blue-600 dark:text-blue-400 mt-0.5 tabular-nums">
            {contestSummary.cfPeak ?? '—'}
          </div>
          <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
            {contestSummary.cfBestRank
              ? `Best Rank #${contestSummary.cfBestRank.toLocaleString()}`
              : 'No CF rank yet'}
          </div>
        </div>

        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            {contestSummary.topGain ? `Top Surge (${contestSummary.topGain.platform})` : 'LeetCode Peak'}
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
            {contestSummary.topGain
              ? contestSummary.topGain.delta >= 0
                ? `+${contestSummary.topGain.delta}`
                : contestSummary.topGain.delta
              : contestSummary.lcPeak ?? '—'}
          </div>
          <div
            className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 truncate tabular-nums"
            title={contestSummary.topGain?.contest || ''}
          >
            {contestSummary.lcBestRank
              ? `LC Best #${contestSummary.lcBestRank.toLocaleString()}`
              : contestSummary.topGain?.contest || 'No LC rank yet'}
          </div>
        </div>
      </div>

      {/* Latest Contest Spotlight Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Codeforces Latest Contest */}
        <div className="rounded-2xl bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/40 dark:from-blue-950/35 dark:via-surface-900 dark:to-indigo-950/20 border border-blue-200/80 dark:border-blue-800/60 p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <PlatformLogo platform="Codeforces" framed className="w-6 h-6" />
              <div>
                <span className="text-xs font-bold text-surface-900 dark:text-surface-100">
                  Latest Codeforces Round
                </span>
                <p className="text-[11px] text-surface-500 dark:text-surface-400">
                  {codeforces.contestsCount > 0
                    ? `${codeforces.contestsCount} rated rounds · Best #${codeforces.bestRank?.toLocaleString() || '—'}`
                    : codeforces.handle
                      ? `@${codeforces.handle}`
                      : 'Handle not configured'}
                </p>
              </div>
            </div>
            {codeforces.rankTitle && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {codeforces.rankTitle}
              </span>
            )}
          </div>

          {cfLatest ? (
            <div className="space-y-2.5">
              {cfLatest.contestUrl ? (
                <a
                  href={cfLatest.contestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 text-sm font-bold text-surface-900 dark:text-surface-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors leading-snug"
                >
                  <span>{cfLatest.contestName}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-60" />
                </a>
              ) : (
                <p className="text-sm font-bold text-surface-900 dark:text-surface-100 leading-snug">
                  {cfLatest.contestName}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-xl bg-white/80 dark:bg-surface-850/90 border border-blue-100 dark:border-blue-900/50 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-surface-400">Rank</div>
                  <div className="text-sm font-black text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                    {cfLatest.rank ? `#${cfLatest.rank.toLocaleString()}` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-surface-850/90 border border-blue-100 dark:border-blue-900/50 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-surface-400">Rating</div>
                  <div
                    className={`text-sm font-black tabular-nums mt-0.5 ${
                      getCFRatingTier(cfLatest.newRating).colorClass
                    }`}
                  >
                    {cfLatest.newRating}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-surface-850/90 border border-blue-100 dark:border-blue-900/50 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-surface-400">Change</div>
                  <div
                    className={`text-sm font-black tabular-nums mt-0.5 ${
                      cfLatest.delta === null
                        ? 'text-surface-500'
                        : cfLatest.delta >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {cfLatest.delta === null
                      ? '—'
                      : cfLatest.delta >= 0
                        ? `+${cfLatest.delta}`
                        : cfLatest.delta}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-surface-500 dark:text-surface-400">
                Held on {formatShortDateLabel(cfLatest.dateISO)}
              </p>
            </div>
          ) : (
            <div className="py-5 text-center text-xs text-surface-500 dark:text-surface-400">
              {codeforces.connected
                ? 'No rated Codeforces contests recorded yet.'
                : 'Connect a Codeforces handle to see contest performance.'}
            </div>
          )}
        </div>

        {/* LeetCode Latest Contest */}
        <div className="rounded-2xl bg-gradient-to-br from-amber-50/80 via-white to-orange-50/40 dark:from-amber-950/35 dark:via-surface-900 dark:to-orange-950/20 border border-amber-200/80 dark:border-amber-800/60 p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <PlatformLogo platform="LeetCode" framed className="w-6 h-6" />
              <div>
                <span className="text-xs font-bold text-surface-900 dark:text-surface-100">
                  Latest LeetCode Contest
                </span>
                <p className="text-[11px] text-surface-500 dark:text-surface-400">
                  {leetcode.attendedContestsCount > 0
                    ? `${leetcode.attendedContestsCount} attended${
                        leetcode.contestTopPercentage !== null
                          ? ` · Top ${leetcode.contestTopPercentage.toFixed(1)}%`
                          : ''
                      }`
                    : leetcode.handle
                      ? `@${leetcode.handle}`
                      : 'Handle not configured'}
                </p>
              </div>
            </div>
            {leetcode.contestBadge && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <Award className="w-3 h-3" /> {leetcode.contestBadge}
              </span>
            )}
          </div>

          {lcLatest ? (
            <div className="space-y-2.5">
              {lcLatest.contestUrl ? (
                <a
                  href={lcLatest.contestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 text-sm font-bold text-surface-900 dark:text-surface-100 hover:text-amber-600 dark:hover:text-amber-400 transition-colors leading-snug"
                >
                  <span>{lcLatest.contestName}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-60" />
                </a>
              ) : (
                <p className="text-sm font-bold text-surface-900 dark:text-surface-100 leading-snug">
                  {lcLatest.contestName}
                </p>
              )}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-xl bg-white/80 dark:bg-surface-850/90 border border-amber-100 dark:border-amber-900/50 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-surface-400">Rank</div>
                  <div className="text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                    {lcLatest.rank ? `#${lcLatest.rank.toLocaleString()}` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-surface-850/90 border border-amber-100 dark:border-amber-900/50 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-surface-400">Solved</div>
                  <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {lcLatest.problemsSolved !== undefined && lcLatest.problemsSolved !== null
                      ? `${lcLatest.problemsSolved}${lcLatest.totalProblems ? `/${lcLatest.totalProblems}` : ''}`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-surface-850/90 border border-amber-100 dark:border-amber-900/50 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-surface-400">Rating</div>
                  <div
                    className={`text-sm font-black tabular-nums mt-0.5 ${
                      getLCRatingTier(lcLatest.newRating).colorClass
                    }`}
                  >
                    {lcLatest.newRating}
                    {lcLatest.delta !== null && (
                      <span
                        className={`ml-1 text-[10px] ${
                          lcLatest.delta >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        ({lcLatest.delta >= 0 ? `+${lcLatest.delta}` : lcLatest.delta})
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-surface-500 dark:text-surface-400">
                Held on {formatShortDateLabel(lcLatest.dateISO)}
                {formatFinishTime(lcLatest.finishTimeSeconds)
                  ? ` · Finish time ${formatFinishTime(lcLatest.finishTimeSeconds)}`
                  : ''}
              </p>
            </div>
          ) : (
            <div className="py-5 text-center text-xs text-surface-500 dark:text-surface-400">
              {leetcode.connected
                ? leetcode.status === 'private_or_not_found'
                  ? 'LeetCode profile is private or handle was not found.'
                  : 'No attended LeetCode contests recorded yet.'
                : 'Connect a LeetCode handle to see contest performance.'}
            </div>
          )}
        </div>
      </div>

      {/* Unified Contest History Table */}
      {allContests.length > 0 && (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
              Recent Contest Log ({filteredContests.length})
            </h3>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-100 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 text-xs font-semibold self-start sm:self-auto">
              {([
                { key: 'all', label: `All (${allContests.length})` },
                { key: 'Codeforces', label: `Codeforces (${codeforces.ratingHistory.length})` },
                { key: 'LeetCode', label: `LeetCode (${leetcode.ratingHistory.length})` },
              ] as const).map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    setPlatformFilter(pill.key);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    platformFilter === pill.key
                      ? 'bg-white dark:bg-surface-800 text-brand-600 dark:text-brand-300 shadow-xs'
                      : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden bg-white dark:bg-surface-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-surface-100/80 dark:bg-surface-800/80 text-surface-600 dark:text-surface-300 font-semibold uppercase text-[10px] tracking-wider border-b border-surface-200 dark:border-surface-700">
                  <tr>
                    <th className="py-2.5 px-3">Platform</th>
                    <th className="py-2.5 px-3">Contest</th>
                    <th className="py-2.5 px-3 text-right">Rank</th>
                    <th className="py-2.5 px-3 text-right">Solved</th>
                    <th className="py-2.5 px-3 text-right">Rating</th>
                    <th className="py-2.5 px-3 text-right">Change</th>
                    <th className="py-2.5 px-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-200/80 dark:divide-surface-800">
                  {pagedContests.map((c) => {
                    const tier =
                      c.platform === 'Codeforces'
                        ? getCFRatingTier(c.newRating)
                        : getLCRatingTier(c.newRating);
                    return (
                      <tr
                        key={c.id}
                        className="hover:bg-surface-50 dark:hover:bg-surface-850/60 transition-colors"
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <PlatformLogo platform={c.platform} framed className="w-5 h-5" />
                            <span className="text-xs font-semibold text-surface-700 dark:text-surface-300 hidden sm:inline">
                              {c.platform === 'Codeforces' ? 'CF' : 'LC'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-[260px]">
                          {c.contestUrl ? (
                            <a
                              href={c.contestUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-surface-900 dark:text-surface-100 hover:text-brand-600 dark:hover:text-brand-400 inline-flex items-center gap-1 truncate max-w-full group"
                              title={c.contestName}
                            >
                              <span className="truncate">{c.contestName}</span>
                              <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-80 shrink-0 transition-opacity" />
                            </a>
                          ) : (
                            <span className="font-semibold text-surface-900 dark:text-surface-100 truncate block">
                              {c.contestName}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-surface-800 dark:text-surface-200 tabular-nums whitespace-nowrap">
                          {c.rank ? `#${c.rank.toLocaleString()}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-surface-600 dark:text-surface-300 tabular-nums whitespace-nowrap">
                          {c.problemsSolved !== undefined && c.problemsSolved !== null
                            ? `${c.problemsSolved}${c.totalProblems ? `/${c.totalProblems}` : ''}`
                            : '—'}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-black tabular-nums whitespace-nowrap ${tier.colorClass}`}>
                          {c.newRating}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap">
                          {c.delta === null ? (
                            <span className="text-surface-400">—</span>
                          ) : c.delta >= 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                              <TrendingUp className="w-3 h-3" />+{c.delta}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                              <TrendingDown className="w-3 h-3" />
                              {c.delta}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right text-xs text-surface-500 dark:text-surface-400 tabular-nums whitespace-nowrap">
                          {formatShortDateLabel(c.dateISO)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-2.5 bg-surface-50/70 dark:bg-surface-850/70 border-t border-surface-200 dark:border-surface-800 text-xs">
                <span className="text-surface-500 dark:text-surface-400 tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredContests.length)} of {filteredContests.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="p-1 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 disabled:opacity-40 cursor-pointer"
                    aria-label="Previous contests page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-semibold text-surface-700 dark:text-surface-200 min-w-[44px] text-center tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="p-1 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 disabled:opacity-40 cursor-pointer"
                    aria-label="Next contests page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
