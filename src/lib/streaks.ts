import { getTodayIST, stepDateString, toISTDateString } from './dateUtils';
import type { Task } from './types';

/**
 * Streak freezes. A freeze covers one missed day by itself: the streak survives,
 * but that day does not count towards it.
 *
 * Everyone starts with one. Every 7 days with a solve earn another, and at most
 * 2 are kept. Days are counted, not tasks, so a freeze cannot be earned by
 * ticking off ten videos in one evening.
 *
 * A day on which nothing was assigned and open keeps the streak for free.
 *
 * Nothing about this is stored: it all follows from the student's tasks. So a
 * solve that is synced late gives the freeze back.
 */
export const FREEZES_START = '2026-12-29'; // Days missed before this ended streaks, and still do. So does a day with nothing assigned
export const FREEZE_LIMIT = 2;
export const DAYS_PER_FREEZE = 7;

export type StreakTask = Pick<Task, 'status' | 'assigned_date' | 'created_at' | 'completed_at'>;

/** Why a day without a solve did not end the streak. */
export type KeptBy = 'freeze' | 'nothing_assigned';

export const KEPT_BY: Record<KeptBy, string> = {
  freeze: 'Streak freeze used',
  nothing_assigned: 'Nothing assigned, streak kept',
};

export interface Streak {
  current: number;
  best: number;
  lastSolveDate: string | null;
  /** Freezes ready to use. */
  freezes: number;
  /** Days with a solve until the next freeze, or null while no more can be kept. */
  daysToNextFreeze: number | null;
  /** Days without a solve that did not end the streak. */
  keptDays: Record<string, KeptBy>;
  /** Missing today would not end the streak. */
  safeToday: boolean;
}

/** Takes all of a student's tasks, the open ones too, in any order. */
export function computeStreak(tasks: StreakTask[], today = getTodayIST()): Streak {
  const spans = tasks.map((t) => {
    const created = toISTDateString(t.created_at || t.assigned_date);
    return {
      // A question that was handed out late could not be solved before it arrived
      from: created > t.assigned_date ? created : t.assigned_date,
      solved: t.status === 'Completed' ? toISTDateString(t.completed_at || '') : null,
    };
  });
  const solvedDays = Array.from(new Set(spans.map((s) => s.solved).filter((d): d is string => Boolean(d)))).sort();
  /** Was there anything to solve on this day, on which nothing was solved? */
  const hadOpenTask = (day: string) => spans.some((s) => s.from <= day && (s.solved === null || s.solved > day));

  let current = 0;
  let best = 0;
  let freezes = 1;
  let progress = 0;
  let expected: string | null = null;
  const keptDays: Record<string, KeptBy> = {};

  // Every day from `expected` up to `end` was missed. Today is never missed yet.
  const missUntil = (end: string) => {
    for (let day = expected; day && day < end && current > 0; day = stepDateString(day, 1)) {
      if (day >= FREEZES_START && !hadOpenTask(day)) {
        keptDays[day] = 'nothing_assigned';
      } else if (day >= FREEZES_START && freezes > 0) {
        freezes--;
        keptDays[day] = 'freeze';
      } else {
        current = 0;
      }
    }
  };

  for (const day of solvedDays) {
    missUntil(day);
    current++;
    best = Math.max(best, current);
    expected = stepDateString(day, 1);
    if (day >= FREEZES_START && freezes < FREEZE_LIMIT && ++progress === DAYS_PER_FREEZE) {
      freezes++;
      progress = 0;
    }
  }
  missUntil(today);
  const lastSolveDate = solvedDays[solvedDays.length - 1] || null;

  return {
    current,
    best,
    lastSolveDate,
    freezes: today >= FREEZES_START ? freezes : 0,
    daysToNextFreeze: freezes < FREEZE_LIMIT ? DAYS_PER_FREEZE - progress : null,
    keptDays,
    safeToday: lastSolveDate === today || (today >= FREEZES_START && (freezes > 0 || !hadOpenTask(today))),
  };
}

/** The columns of user_stats that hold the streak. */
export interface StreakMetrics {
  current_streak: number;
  max_streak: number;
  last_solve_date: string | null;
}

/** The saved best streak never goes down, even when old tasks are deleted. */
export function computeStreakMetrics(
  tasks: StreakTask[],
  existingMaxStreak = 0,
  existingLastSolveDate: string | null = null
): StreakMetrics {
  const streak = computeStreak(tasks);
  return {
    current_streak: streak.current,
    max_streak: Math.max(streak.best, existingMaxStreak || 0),
    last_solve_date: streak.lastSolveDate || existingLastSolveDate,
  };
}
