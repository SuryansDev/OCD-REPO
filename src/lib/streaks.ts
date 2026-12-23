import { getDateOffsetIST, getTodayIST, stepDateString, toISTDateString } from './dateUtils';

export interface StreakMetrics {
  current_streak: number;
  max_streak: number;
  last_solve_date: string | null;
}

// ─── Pure IST Streak Calculation ─────────────────────────────
export function computeStreakMetricsFromDates(
  completedDates: string[],
  existingMaxStreak = 0,
  existingLastSolveDate: string | null = null
): StreakMetrics {
  const uniqueDates = Array.from(
    new Set(completedDates.map((d) => toISTDateString(d)).filter(Boolean))
  )
    .sort()
    .reverse();

  if (uniqueDates.length === 0) {
    return {
      current_streak: 0,
      max_streak: existingMaxStreak || 0,
      last_solve_date: existingLastSolveDate,
    };
  }

  const todayIST = getTodayIST();
  const yesterdayIST = getDateOffsetIST(-1);

  let currentStreak = 0;
  let checkDate: string | null =
    uniqueDates[0] === todayIST || uniqueDates[0] === yesterdayIST ? uniqueDates[0] : null;

  if (checkDate) {
    for (const d of uniqueDates) {
      if (d === checkDate) {
        currentStreak++;
        checkDate = stepDateString(checkDate, -1);
      } else if (d < checkDate) {
        break;
      }
    }
  }

  // Also calculate longest consecutive streak in history (uniqueDates is sorted desc)
  let bestHistoricalStreak = 0;
  let run = 0;
  let expectedDate: string | null = null;
  for (const d of uniqueDates) {
    if (expectedDate === null || d !== expectedDate) {
      run = 1;
    } else {
      run++;
    }
    if (run > bestHistoricalStreak) {
      bestHistoricalStreak = run;
    }
    expectedDate = stepDateString(d, -1);
  }

  return {
    current_streak: currentStreak,
    max_streak: Math.max(currentStreak, bestHistoricalStreak, existingMaxStreak || 0),
    last_solve_date: uniqueDates[0],
  };
}
