import { stepDateString, toISTDateString } from './dateUtils';

/** The leaderboard week runs Monday 00:00 to Sunday 24:00 IST. */
export function getWeekStart(dateIST: string): string {
  const day = new Date(`${dateIST}T00:00:00Z`).getUTCDay();
  return stepDateString(dateIST, -((day + 6) % 7));
}

export function istMidnight(dateIST: string): Date {
  return new Date(`${dateIST}T00:00:00+05:30`);
}

export interface WeeklyScore {
  solved: number;
  /** Days of the week with at least one solve. */
  days: number;
  /** When the current score was reached, so ties go to whoever got there first. */
  last_at: string | null;
}

export interface CompletedRow {
  assigned_to: string;
  platform: string;
  problem_slug_or_id: string;
  completed_at: string;
  created_at: string;
}

/**
 * Scores [weekStart, weekStart + 7 days). Counts different problems, not
 * assignments. Videos are left out, and so are problems that had already been
 * solved before they were assigned (see getCompletionTime).
 */
export function computeWeeklyScores(rows: CompletedRow[], weekStart: string): Map<string, WeeklyScore> {
  const weekEnd = stepDateString(weekStart, 7);
  const byUser = new Map<string, Map<string, string>>();

  for (const row of rows) {
    const day = toISTDateString(row.completed_at);
    if (day < weekStart || day >= weekEnd) continue;
    if (row.platform === 'YouTube') continue;
    if (Date.parse(row.completed_at) === Date.parse(row.created_at)) continue;

    const problems = byUser.get(row.assigned_to) || new Map<string, string>();
    const key = `${row.platform}:${row.problem_slug_or_id}`;
    const earlier = problems.get(key);
    if (!earlier || Date.parse(row.completed_at) < Date.parse(earlier)) problems.set(key, row.completed_at);
    byUser.set(row.assigned_to, problems);
  }

  const scores = new Map<string, WeeklyScore>();
  byUser.forEach((problems, userId) => {
    const times = Array.from(problems.values()).sort((a, b) => Date.parse(a) - Date.parse(b));
    scores.set(userId, {
      solved: times.length,
      days: new Set(times.map((t) => toISTDateString(t))).size,
      last_at: times[times.length - 1],
    });
  });
  return scores;
}

/** Most solved, then most active days, then whoever got there first. */
export function compareWeekly(a?: WeeklyScore | null, b?: WeeklyScore | null): number {
  return (
    (b?.solved || 0) - (a?.solved || 0) ||
    (b?.days || 0) - (a?.days || 0) ||
    Date.parse(a?.last_at || '9999-01-01') - Date.parse(b?.last_at || '9999-01-01')
  );
}
