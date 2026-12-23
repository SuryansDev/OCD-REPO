import { CP31_SHEET_LENGTH, getSheetProblem } from './cp31';
import { getTodayIST } from './dateUtils';
import type { SheetSchedule } from './types';

const NOTHING = { rolledOutCount: 0, totalTasksCreated: 0, errors: [] as string[] };

/** True when the sheets migration has not been run yet. */
export function isMissingTable(error: any): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

/** Approved students who receive a sheet's questions. */
async function getRecipients(supabase: any, schedule: SheetSchedule): Promise<string[]> {
  let query = supabase.from('users').select('id').neq('role', 'admin').eq('approval_status', 'approved');

  if (schedule.target_year) {
    if (schedule.target_year !== 'all') query = query.eq('year', schedule.target_year);
  } else {
    const { data, error } = await supabase.from('mentorships').select('mentee_id').eq('mentor_id', schedule.mentor_id);
    if (error) throw new Error(error.message);
    if (!data?.length) return [];
    query = query.in('id', data.map((m: any) => m.mentee_id));
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((u: any) => u.id);
}

async function rollOutOne(supabase: any, schedule: SheetSchedule, today: string): Promise<number | null> {
  const problem = getSheetProblem(schedule.rating, schedule.next_index);
  if (!problem) {
    await supabase.from('sheet_schedules').update({ status: 'completed' }).eq('id', schedule.id);
    return null;
  }

  // Nobody to send it to yet: keep the question for a day when there is.
  const recipients = await getRecipients(supabase, schedule);
  if (recipients.length === 0) return null;

  // Claim today's question first. Only one of several simultaneous visits can
  // match these conditions, so a question can never go out twice.
  const nextIndex = schedule.next_index + 1;
  const { data: claimed, error: claimError } = await supabase
    .from('sheet_schedules')
    .update({
      next_index: nextIndex,
      last_rollout_date: today,
      status: nextIndex >= CP31_SHEET_LENGTH ? 'completed' : 'active',
    })
    .eq('id', schedule.id)
    .eq('status', 'active')
    .eq('next_index', schedule.next_index)
    .or(`last_rollout_date.is.null,last_rollout_date.lt.${today}`)
    .select('id')
    .maybeSingle();
  if (claimError) throw new Error(claimError.message);
  if (!claimed) return null;

  try {
    const { data: existing, error: existingError } = await supabase
      .from('tasks')
      .select('assigned_to')
      .in('assigned_to', recipients)
      .eq('platform', 'Codeforces')
      .eq('problem_slug_or_id', problem.id)
      .eq('assigned_date', today);
    if (existingError) throw new Error(existingError.message);

    const alreadyAssigned = new Set((existing || []).map((t: any) => t.assigned_to));
    const rows = recipients
      .filter((id) => !alreadyAssigned.has(id))
      .map((id) => ({
        assigned_by: schedule.mentor_id,
        assigned_to: id,
        platform: 'Codeforces',
        problem_slug_or_id: problem.id,
        status: 'Pending',
        assigned_date: today,
      }));

    if (rows.length > 0) {
      const { error } = await supabase.from('tasks').insert(rows);
      if (error) throw new Error(error.message);
    }
    return rows.length;
  } catch (err) {
    // Give the question back so the next visit tries it again.
    await supabase
      .from('sheet_schedules')
      .update({
        next_index: schedule.next_index,
        last_rollout_date: schedule.last_rollout_date,
        status: 'active',
      })
      .eq('id', schedule.id)
      .eq('next_index', nextIndex);
    throw err;
  }
}

/**
 * Assigns today's question from every active sheet: one per sheet per day, in
 * sheet order, until its 31 questions run out. Safe to call on every visit.
 */
export async function rollOutSheets(supabase: any, targetDateIST?: string) {
  const today = targetDateIST || getTodayIST();
  const { data: due, error } = await supabase
    .from('sheet_schedules')
    .select('*')
    .eq('status', 'active')
    .lte('start_date', today)
    .or(`last_rollout_date.is.null,last_rollout_date.lt.${today}`)
    .order('rating', { ascending: true });

  if (error) return isMissingTable(error) ? NOTHING : { ...NOTHING, errors: [`Sheets: ${error.message}`] };

  const result = { rolledOutCount: 0, totalTasksCreated: 0, errors: [] as string[] };
  for (const schedule of (due || []) as SheetSchedule[]) {
    try {
      const created = await rollOutOne(supabase, schedule, today);
      if (created !== null) {
        result.rolledOutCount++;
        result.totalTasksCreated += created;
      }
    } catch (err: any) {
      result.errors.push(`Sheet ${schedule.id}: ${err?.message || err}`);
    }
  }
  return result;
}
