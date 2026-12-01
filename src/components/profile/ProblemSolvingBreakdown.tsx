'use client';

import React from 'react';
import type { CodeforcesAnalytics, LeetCodeAnalytics } from '@/lib/profileAnalytics';
import PlatformLogo from '@/components/PlatformLogo';
import { BarChart3, Hash, AlertCircle } from 'lucide-react';

interface ProblemSolvingBreakdownProps {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
}

export default function ProblemSolvingBreakdown({
  codeforces,
  leetcode,
}: ProblemSolvingBreakdownProps) {
  const lcTotal = leetcode.totalSolved || 0;
  const easyPct = lcTotal > 0 ? (leetcode.easySolved / lcTotal) * 100 : 0;
  const medPct = lcTotal > 0 ? (leetcode.mediumSolved / lcTotal) * 100 : 0;
  const hardPct = lcTotal > 0 ? (leetcode.hardSolved / lcTotal) * 100 : 0;

  const maxCFBucket = Math.max(
    1,
    ...(codeforces.ratingDistribution || []).map((b) => b.count)
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
      {/* LeetCode Breakdown */}
      <div className="card p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <PlatformLogo platform="LeetCode" framed className="w-7 h-7" />
              <div>
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  LeetCode Problem Solving
                </h2>
                <p className="text-xs text-surface-500 dark:text-surface-400">
                  {leetcode.handle ? `@${leetcode.handle}` : 'Handle not set'}
                  {leetcode.globalProfileRanking
                    ? ` · Global Rank #${leetcode.globalProfileRanking.toLocaleString()}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {lcTotal.toLocaleString()}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                Solved
              </div>
            </div>
          </div>

          {leetcode.status === 'private_or_not_found' ? (
            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 p-4 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                {leetcode.errorMsg || 'LeetCode profile is private or could not be found.'}
              </span>
            </div>
          ) : (
            <>
              {/* Stacked Progress Bar */}
              <div className="w-full h-2.5 rounded-full bg-surface-100 dark:bg-surface-800 overflow-hidden flex mb-4">
                {easyPct > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${easyPct}%` }}
                    title={`Easy: ${leetcode.easySolved}`}
                  />
                )}
                {medPct > 0 && (
                  <div
                    className="h-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${medPct}%` }}
                    title={`Medium: ${leetcode.mediumSolved}`}
                  />
                )}
                {hardPct > 0 && (
                  <div
                    className="h-full bg-rose-500 transition-all duration-500"
                    style={{ width: `${hardPct}%` }}
                    title={`Hard: ${leetcode.hardSolved}`}
                  />
                )}
              </div>

              {/* Difficulty Cards */}
              <div className="grid grid-cols-3 gap-2.5 mb-5">
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Easy
                  </div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {leetcode.easySolved}
                  </div>
                  <div className="text-[11px] text-surface-500 dark:text-surface-400 tabular-nums">
                    {lcTotal > 0 ? `${Math.round(easyPct)}%` : '0%'}
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Medium
                  </div>
                  <div className="text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                    {leetcode.mediumSolved}
                  </div>
                  <div className="text-[11px] text-surface-500 dark:text-surface-400 tabular-nums">
                    {lcTotal > 0 ? `${Math.round(medPct)}%` : '0%'}
                  </div>
                </div>

                <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/50 p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Hard
                  </div>
                  <div className="text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                    {leetcode.hardSolved}
                  </div>
                  <div className="text-[11px] text-surface-500 dark:text-surface-400 tabular-nums">
                    {lcTotal > 0 ? `${Math.round(hardPct)}%` : '0%'}
                  </div>
                </div>
              </div>

              {/* Top LeetCode Tags */}
              {leetcode.topTags.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2 flex items-center gap-1">
                    <Hash className="w-3 h-3" /> Top Topics
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {leetcode.topTags.map((t) => (
                      <span
                        key={t.tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-100 dark:bg-surface-850 text-surface-700 dark:text-surface-300 border border-surface-200/80 dark:border-surface-800"
                      >
                        <span>{t.tag}</span>
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {t.count}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Codeforces Breakdown */}
      <div className="card p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <PlatformLogo platform="Codeforces" framed className="w-7 h-7" />
              <div>
                <h2 className="text-base font-bold text-surface-900 dark:text-surface-100">
                  Codeforces Problem Solving
                </h2>
                <p className="text-xs text-surface-500 dark:text-surface-400">
                  {codeforces.handle ? `@${codeforces.handle}` : 'Handle not set'}
                  {codeforces.maxRating ? ` · Max Rating ${codeforces.maxRating}` : ''}
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-blue-600 dark:text-blue-400 tabular-nums">
                {(codeforces.totalSolved || 0).toLocaleString()}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                Solved
              </div>
            </div>
          </div>

          {codeforces.status === 'private_or_not_found' ? (
            <div className="rounded-xl bg-rose-50/80 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 p-4 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{codeforces.errorMsg || 'Codeforces handle not found.'}</span>
            </div>
          ) : codeforces.ratingDistribution.length > 0 ? (
            <>
              <div className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2.5 flex items-center gap-1">
                <BarChart3 className="w-3 h-3" /> Solved by Problem Rating
              </div>
              <div className="space-y-2 mb-5">
                {codeforces.ratingDistribution.map((b) => {
                  const widthPct = b.count > 0 ? Math.max(4, (b.count / maxCFBucket) * 100) : 0;
                  return (
                    <div key={b.bucket} className="flex items-center gap-3 text-xs">
                      <span className="w-20 shrink-0 font-mono text-[11px] font-semibold text-surface-600 dark:text-surface-300">
                        {b.bucket}
                      </span>
                      <div className="flex-1 h-3 rounded-full bg-surface-100 dark:bg-surface-850 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: b.color,
                          }}
                        />
                      </div>
                      <span className="w-10 text-right font-bold text-surface-800 dark:text-surface-200 tabular-nums">
                        {b.count}
                      </span>
                    </div>
                  );
                })}
              </div>

              {codeforces.topTags.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2 flex items-center gap-1">
                    <Hash className="w-3 h-3" /> Top Problem Tags
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {codeforces.topTags.map((t) => (
                      <span
                        key={t.tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-surface-100 dark:bg-surface-850 text-surface-700 dark:text-surface-300 border border-surface-200/80 dark:border-surface-800"
                      >
                        <span>{t.tag}</span>
                        <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                          {t.count}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {codeforces.recentSubmissionsTruncated && (
                <p className="mt-3 text-[11px] text-surface-400 dark:text-surface-500">
                  Rating breakdown &amp; tags reflect the latest {codeforces.analyzedSubmissionCount?.toLocaleString()} Codeforces submissions.
                </p>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-surface-200 dark:border-surface-800 py-8 text-center text-xs text-surface-500 dark:text-surface-400">
              {codeforces.connected
                ? 'No Codeforces problem submissions found yet.'
                : 'Connect a Codeforces handle to inspect difficulty distribution and tags.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
