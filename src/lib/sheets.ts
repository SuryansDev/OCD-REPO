import { assignToStudents, getActiveMentees, getYearStudents } from './assign';
import { CP31_SHEET_LENGTH, getSheetProblem } from './cp31';
import { getTodayIST } from './dateUtils';
import type { SheetSchedule } from './types';

const NOTHING = { rolledOutCount: 0, totalTasksCreated: 0, errors: [] as string[] };

/** True when the sheets migration has not been run yet. */
export function isMissingTable(error: any): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

/** Who receives a sheet's questions: the same people as when the mentor or an admin assigns one by hand. */
const getRecipients = async (supabase: any, schedule: SheetSchedule): Promise<string[]> =>
  schedule.target_year ? getYearStudents(supabase, schedule.target_year) : (await getActiveMentees(supabase, schedule.mentor_id)).ids;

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
  const isLast = nextIndex >= CP31_SHEET_LENGTH;
  const { data: claimed, error: claimError } = await supabase
    .from('sheet_schedules')
    .update({
      next_index: nextIndex,
      last_rollout_date: today,
      status: isLast ? 'completed' : 'active',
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
    return await assignToStudents(
      supabase,
      { assigned_by: schedule.mentor_id, platform: 'Codeforces', problem_slug_or_id: problem.id, assigned_date: today },
      recipients
    );
  } catch (err) {
    // Give the question back so the next visit tries it again. Somebody can have paused or stopped the sheet
    // meanwhile, so its status only changes when it is the one from above.
    await supabase
      .from('sheet_schedules')
      .update({
        next_index: schedule.next_index,
        last_rollout_date: schedule.last_rollout_date,
      })
      .eq('id', schedule.id)
      .eq('next_index', nextIndex);
    if (isLast) await supabase.from('sheet_schedules').update({ status: 'active' }).eq('id', schedule.id).eq('status', 'completed');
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
