import { fetchAllRows } from './fetchAllRows';
import type { Platform } from './types';

/** Short enough for one request: the ids are part of its address. */
export const ID_CHUNK = 100;

export const chunksOf = <T>(items: T[], size = ID_CHUNK): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

/** Keeps the code, because what it means is explained elsewhere. */
const toError = ({ message, code }: { message: string; code?: string }) => Object.assign(new Error(message), { code });

/** The approved students of a year, or of every year. */
export async function getYearStudents(supabase: any, year: string): Promise<string[]> {
  const rows = await fetchAllRows<{ id: string }>((from, to) => {
    const query = supabase.from('users').select('id').neq('role', 'admin').eq('approval_status', 'approved');
    return (year === 'all' ? query : query.eq('year', year)).order('id', { ascending: true }).range(from, to);
  });
  return rows.map((row) => row.id);
}

/** Deactivated mentees are not shown to their mentor, so they get no questions either. `total` counts them too. */
export async function getActiveMentees(supabase: any, mentorId: string): Promise<{ ids: string[]; total: number }> {
  const { data, error } = await supabase.from('mentorships').select('mentee_id').eq('mentor_id', mentorId);
  if (error) throw toError(error);
  const menteeIds = Array.from(new Set<string>((data || []).map((m: any) => m.mentee_id)));
  const ids: string[] = [];
  for (const chunk of chunksOf(menteeIds)) {
    const { data: mentees, error: menteesError } = await supabase.from('users').select('id, role, approval_status').in('id', chunk);
    if (menteesError) throw toError(menteesError);
    ids.push(...(mentees || []).filter((m: any) => m.approval_status === 'approved' || m.role === 'admin').map((m: any) => m.id));
  }
  return { ids, total: menteeIds.length };
}

interface Assignment {
  assigned_by: string;
  platform: Platform;
  problem_slug_or_id: string;
  assigned_date: string;
}

/**
 * Gives a problem to each of these students who does not have it for that day yet, and returns how many
 * that were. Throws when something could not be read or saved: asking again then only adds who is missing.
 */
export async function assignToStudents(supabase: any, assignment: Assignment, studentIds: string[]): Promise<number> {
  const { assigned_by, platform, problem_slug_or_id, assigned_date } = assignment;
  let created = 0;
  for (const chunk of chunksOf(Array.from(new Set(studentIds)).filter(Boolean))) {
    for (let attempt = 1; ; attempt++) {
      const { data: existing, error: readError } = await supabase
        .from('tasks')
        .select('assigned_to')
        .in('assigned_to', chunk)
        .eq('platform', platform)
        .eq('problem_slug_or_id', problem_slug_or_id)
        .eq('assigned_date', assigned_date);
      if (readError) throw toError(readError);

      const have = new Set((existing || []).map((t: any) => t.assigned_to));
      const rows = chunk
        .filter((id) => !have.has(id))
        .map((id) => ({ assigned_by, assigned_to: id, platform, problem_slug_or_id, status: 'Pending', assigned_date }));
      if (rows.length === 0) break;

      const { error } = await supabase.from('tasks').insert(rows);
      if (!error) {
        created += rows.length;
        break;
      }
      // 23505: somebody else gave one of them the same problem in between, and then nothing of this was saved
      if (error.code !== '23505' || attempt > 1) throw toError(error);
    }
  }
  return created;
}
