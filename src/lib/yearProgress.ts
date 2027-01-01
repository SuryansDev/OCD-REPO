import { fetchAllRows } from './fetchAllRows';
import type { UserProfile } from './types';

/** They do not change. The database wants them in every row. */
const SAME = ['id', 'email', 'full_name', 'role'] as const;
/** These too, until google_auth_support.sql has been run. */
const SAME_BEFORE_GOOGLE = [...SAME, 'branch', 'contact_number', 'roll_number', 'cf_handle', 'lc_handle'] as const;
const NOT_NULL_VIOLATION = '23502';

type Student = Pick<UserProfile, (typeof SAME_BEFORE_GOOGLE)[number] | 'approval_status' | 'year' | 'just_promoted'>;

/** How many students move up, by the year they are in now. */
export type YearCounts = Record<string, number>;

/** The year after this one, or null for alumni and accounts without a year. */
export function nextYear(year: string | null | undefined): string | null {
  const now = Number(year?.match(/^\D*([1-4])(?!\d)/)?.[1]);
  if (!now) return null;
  return now === 4 ? 'Alumni' : String(now + 1);
}

/** Only approved accounts move up. Admins, deactivated and waiting ones stay as they are. */
const moves = (user: Pick<Student, 'role' | 'approval_status' | 'year'>) =>
  user.role !== 'admin' && user.approval_status === 'approved' && nextYear(user.year) !== null;

export function countMoves(users: Pick<Student, 'role' | 'approval_status' | 'year'>[]): YearCounts {
  const counts: YearCounts = {};
  for (const user of users.filter(moves)) {
    const from = nextYear(user.year) === 'Alumni' ? '4' : String(Number(nextYear(user.year)) - 1);
    counts[from] = (counts[from] ?? 0) + 1;
  }
  return counts;
}

const isSame = (a: YearCounts, b: YearCounts) => ['1', '2', '3', '4'].every((year) => (a[year] ?? 0) === (b[year] ?? 0));

export type ProgressResult = { moved: number } | { refused: 'changed' | 'again' };

/**
 * Moves every student up one year, all in one statement: either everybody moves or nobody.
 * `seen` is what the admin agreed to. When it is not true any more, somebody else was faster,
 * or the page is old. `again` is needed soon after the last time, while most have not seen it yet.
 */
export async function progressYears(supabase: any, seen: YearCounts, again: boolean): Promise<ProgressResult> {
  // All columns, because just_promoted is missing until add_mentor_availability.sql has been run
  const users = await fetchAllRows<Student>((from, to) =>
    supabase.from('users').select('*').eq('approval_status', 'approved').neq('role', 'admin').order('id', { ascending: true }).range(from, to)
  );
  const students = users.filter(moves);
  if (!isSame(countMoves(students), seen)) return { refused: 'changed' };
  if (students.length === 0) return { moved: 0 };
  if (!again && students.filter((s) => s.just_promoted).length * 2 >= students.length) return { refused: 'again' };

  const canMark = 'just_promoted' in students[0];
  const save = (same: readonly (keyof Student)[]) =>
    supabase.from('users').upsert(
      students.map((student) => ({
        ...Object.fromEntries(same.map((column) => [column, student[column]])),
        year: nextYear(student.year),
        ...(canMark ? { just_promoted: true } : {}),
      })),
      { onConflict: 'id' }
    );
  let { error } = await save(SAME);
  // Only then, because a handle that somebody saves at this moment would be written over
  if (error?.code === NOT_NULL_VIOLATION) ({ error } = await save(SAME_BEFORE_GOOGLE));
  if (error) throw new Error(error.message);
  return { moved: students.length };
}
