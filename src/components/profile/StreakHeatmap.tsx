'use client';

import React, { useMemo, useState } from 'react';
import {
  buildHeatmapGrid,
  formatShortDateLabel,
  mergeDailyCounts,
  type CodeforcesAnalytics,
  type HeatmapDay,
  type LeetCodeAnalytics,
  type TaskAnalyticsSummary,
} from '@/lib/profileAnalytics';
import { Flame, Calendar, CheckCircle2, AlertTriangle, Sparkles } from 'lucide-react';

interface StreakHeatmapProps {
  tasks: TaskAnalyticsSummary;
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
  isOwnProfile: boolean;
  todayIST: string;
}

type ActivitySource = 'ocd' | 'combined';

const LEVEL_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-surface-100 dark:bg-surface-850 border-surface-200/70 dark:border-surface-800',
  1: 'bg-emerald-200 dark:bg-emerald-950/90 border-emerald-300/70 dark:border-emerald-800/80',
  2: 'bg-emerald-400 dark:bg-emerald-700 border-emerald-500/60 dark:border-emerald-600/80',
  3: 'bg-emerald-500 dark:bg-emerald-500 border-emerald-600/60 dark:border-emerald-400/70',
  4: 'bg-emerald-600 dark:bg-emerald-400 border-emerald-700/70 dark:border-emerald-300/80',
};

export default function StreakHeatmap({
  tasks,
  codeforces,
  leetcode,
  isOwnProfile,
  todayIST,
}: StreakHeatmapProps) {
  const hasExternalActivity = useMemo(
    () =>
      Object.keys(leetcode.dailySubmissionCounts || {}).length > 0 ||
      Object.keys(codeforces.dailySubmissionCounts || {}).length > 0,
    [leetcode.dailySubmissionCounts, codeforces.dailySubmissionCounts]
  );

  const [source, setSource] = useState<ActivitySource>('ocd');
  const [weeksCount, setWeeksCount] = useState<26 | 52>(26);
  const [selectedDay, setSelectedDay] = useState<HeatmapDay | null>(null);

  const externalCombined = useMemo(
    () => mergeDailyCounts(leetcode.dailySubmissionCounts, codeforces.dailySubmissionCounts),
    [leetcode.dailySubmissionCounts, codeforces.dailySubmissionCounts]
  );

  const activeMap = useMemo(() => {
    if (source === 'combined' && hasExternalActivity) {
      return mergeDailyCounts(tasks.dailyTaskCounts, externalCombined);
    }
    return tasks.dailyTaskCounts;
  }, [source, hasExternalActivity, tasks.dailyTaskCounts, externalCombined]);

  const grid = useMemo(
    () =>
      buildHeatmapGrid(
        activeMap,
        todayIST,
        weeksCount,
        tasks.dailyTaskCounts,
        externalCombined
      ),
    [activeMap, todayIST, weeksCount, tasks.dailyTaskCounts, externalCombined]
  );

  const streakAtRisk = isOwnProfile && tasks.currentStreak > 0 && !tasks.solvedToday;

  return (
    <div className="card p-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/70 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-800/70">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                Streaks &amp; Consistency
              </h2>
              {tasks.solvedToday ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 className="w-3 h-3" /> Solved Today
                </span>
              ) : streakAtRisk ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <AlertTriangle className="w-3 h-3" /> Complete 1 task today to keep streak
                </span>
              ) : null}
            </div>
            <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
              Daily IST assignment streak and coding activity calendar
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {hasExternalActivity && (
            <div className="inline-flex items-center p-1 rounded-xl bg-surface-100 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setSource('ocd');
                  setSelectedDay(null);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  source === 'ocd'
                    ? 'bg-white dark:bg-surface-800 text-emerald-600 dark:text-emerald-400 shadow-xs border border-surface-200/80 dark:border-surface-700'
                    : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
                }`}
              >
                OCD Tasks
              </button>
              <button
                type="button"
                onClick={() => {
                  setSource('combined');
                  setSelectedDay(null);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  source === 'combined'
                    ? 'bg-white dark:bg-surface-800 text-brand-600 dark:text-brand-300 shadow-xs border border-surface-200/80 dark:border-surface-700'
                    : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
                }`}
              >
                All Activity
              </button>
            </div>
          )}

          <div className="inline-flex items-center p-1 rounded-xl bg-surface-100 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setWeeksCount(26)}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                weeksCount === 26
                  ? 'bg-white dark:bg-surface-800 text-surface-900 dark:text-surface-100 shadow-xs'
                  : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-200'
              }`}
            >
              6M
            </button>
            <button
              type="button"
              onClick={() => setWeeksCount(52)}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                weeksCount === 52
                  ? 'bg-white dark:bg-surface-800 text-surface-900 dark:text-surface-100 shadow-xs'
                  : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-200'
              }`}
            >
              1Y
            </button>
          </div>
        </div>
      </div>

      {/* Streak Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="rounded-xl bg-gradient-to-br from-orange-50 to-amber-50/70 dark:from-orange-950/35 dark:to-amber-950/20 border border-orange-200/80 dark:border-orange-800/60 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300">
            Current Streak
          </div>
          <div className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-0.5 tabular-nums flex items-center gap-1.5">
            <span>{tasks.currentStreak}</span>
            <span className="text-base">{tasks.currentStreak > 0 ? '🔥' : ''}</span>
          </div>
          <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">
            {tasks.currentStreak === 1 ? 'day in a row' : 'days in a row'}
          </div>
        </div>

        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            Longest Streak
          </div>
          <div className="text-2xl font-black text-surface-900 dark:text-surface-100 mt-0.5 tabular-nums">
            {tasks.maxStreak}
          </div>
          <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">
            All-time best (OCD)
          </div>
        </div>

        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            Active Days
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
            {grid.activeDays}
          </div>
          <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
            {grid.totalCount} {source === 'combined' ? 'actions' : 'tasks'} in {weeksCount}w
          </div>
        </div>

        <div className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
            {leetcode.lcStreak !== null ? 'LeetCode Streak' : 'Last Active'}
          </div>
          {leetcode.lcStreak !== null ? (
            <>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                {leetcode.lcStreak}
              </div>
              <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
                {leetcode.lcTotalActiveDays ?? 0} total LC active days
              </div>
            </>
          ) : (
            <>
              <div className="text-sm font-bold text-surface-900 dark:text-surface-100 mt-1.5 truncate">
                {tasks.lastSolveDate ? formatShortDateLabel(tasks.lastSolveDate) : 'No solves yet'}
              </div>
              <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-1">
                Last completed task
              </div>
            </>
          )}
        </div>
      </div>

      {/* Heatmap Matrix */}
      <div className="rounded-2xl border border-surface-200/80 dark:border-surface-800 bg-surface-50/40 dark:bg-surface-950/50 p-4">
        <div className="overflow-x-auto pb-1">
          <div className="inline-block min-w-max">
            {/* Month Labels */}
            <div className="flex items-center mb-1.5 pl-8 relative h-4">
              {grid.monthLabels.map((m) => (
                <span
                  key={`${m.label}-${m.weekIndex}`}
                  className="text-[10px] font-semibold text-surface-500 dark:text-surface-400 absolute"
                  style={{ left: `${32 + m.weekIndex * 15}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              {/* Weekday Labels */}
              <div className="grid grid-rows-7 gap-[3px] text-[10px] font-medium text-surface-400 dark:text-surface-500 pr-1 select-none w-6 text-right">
                <span className="h-3 leading-3" />
                <span className="h-3 leading-3">Mon</span>
                <span className="h-3 leading-3" />
                <span className="h-3 leading-3">Wed</span>
                <span className="h-3 leading-3" />
                <span className="h-3 leading-3">Fri</span>
                <span className="h-3 leading-3" />
              </div>

              {/* Week Columns */}
              <div className="flex gap-[3px]">
                {grid.weeks.map((week, wIdx) => (
                  <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                    {week.map((day) => {
                      if (day.isFuture) {
                        return <div key={day.date} className="w-3 h-3 rounded-[3px] opacity-0" />;
                      }
                      const isSelected = selectedDay?.date === day.date;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onMouseEnter={() => setSelectedDay(day)}
                          onFocus={() => setSelectedDay(day)}
                          onClick={() => setSelectedDay(day)}
                          className={`w-3 h-3 rounded-[3px] border transition-transform cursor-pointer ${
                            LEVEL_COLORS[day.level]
                          } ${
                            day.isToday ? 'ring-1 ring-brand-500 dark:ring-brand-400 ring-offset-1 dark:ring-offset-surface-950' : ''
                          } ${isSelected ? 'scale-125 z-10' : 'hover:scale-125'}`}
                          title={`${formatShortDateLabel(day.date)}: ${day.count} ${
                            source === 'combined' ? 'activity count' : day.count === 1 ? 'task' : 'tasks'
                          }`}
                          aria-label={`${day.date}: ${day.count}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Readout & Legend */}
        <div className="mt-3 pt-3 border-t border-surface-200/70 dark:border-surface-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-surface-600 dark:text-surface-300 min-h-[20px]">
            <Calendar className="w-3.5 h-3.5 text-surface-400 shrink-0" />
            {selectedDay ? (
              <span>
                <strong className="text-surface-900 dark:text-surface-100 tabular-nums">
                  {selectedDay.count}
                </strong>{' '}
                {source === 'combined'
                  ? `total actions (OCD: ${selectedDay.ocdCount || 0}, LC/CF: ${selectedDay.externalCount || 0})`
                  : selectedDay.count === 1
                    ? 'OCD task completed'
                    : 'OCD tasks completed'}{' '}
                on <span className="font-semibold">{formatShortDateLabel(selectedDay.date)}</span>
              </span>
            ) : (
              <span className="text-surface-500 dark:text-surface-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                Hover or tap any square to inspect daily solves (IST)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-surface-500 dark:text-surface-400 self-end sm:self-center">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={`w-3 h-3 rounded-[3px] border inline-block ${LEVEL_COLORS[lvl]}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>
    </div>
  );
}
