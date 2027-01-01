import { getDateOffsetIST, getTodayIST } from '../dateUtils';
import { fetchAllRows } from '../fetchAllRows';
import { STREAK_REMINDER, buildStreakEmail, isStreakAtRisk, selectReminderCandidates } from '../reminders';
import { fetchAllUserStats, recalculateUserStreak, syncAllUserStreaksFromDB } from '../syncEngine';
import { verifyUserTasks } from '../verification';
import { createMailer, isMailerConfigured } from './mailer';

export interface ReminderResult {
  sent: number;
  failed: number;
  /** Solved something today that had not been synced yet, or would keep the streak anyway, so no email was needed. */
  alreadySolved: number;
  partial: boolean;
  message: string;
}

const nothing = (message: string): ReminderResult => ({ sent: 0, failed: 0, alreadySolved: 0, partial: false, message });

/**
 * Evening job: emails students whose streak ends at midnight.
 * Only years an admin switched on are included. If that setting cannot be read
 * for any reason, nobody is emailed.
 */
export async function sendStreakReminders(
  supabase: any,
  options: { budgetMs: number; appUrl: string; mailer?: ReturnType<typeof createMailer> }
): Promise<ReminderResult> {
  const deadline = Date.now() + options.budgetMs;
  const { data: settings, error } = await supabase.from('email_settings').select('year').eq('enabled', true);
  if (error) return nothing(`Reminders are off: ${error.message}`);

  const enabledYears = (settings || []).map((s: any) => String(s.year));
  if (enabledYears.length === 0) return nothing('Reminders are off for every year.');
  if (!options.mailer && !isMailerConfigured()) return nothing('Email is not set up: SMTP_USER and SMTP_PASS are missing.');

  const today = getTodayIST();
  const yesterday = getDateOffsetIST(-1);
  await syncAllUserStreaksFromDB(supabase);

  const [students, streaks, logRes] = await Promise.all([
    fetchAllRows<any>((from, to) =>
      supabase
        .from('users')
        .select('id, full_name, email, year, role, approval_status, cf_handle, lc_handle')
        .in('year', enabledYears)
        .eq('approval_status', 'approved')
        .order('id', { ascending: true })
        .range(from, to)
    ).catch((err: Error) => ({ error: err })),
    fetchAllUserStats(supabase),
    supabase.from('email_log').select('user_id').eq('kind', STREAK_REMINDER).eq('sent_on', today),
  ]);
  if ('error' in students) return nothing(`Reminders were skipped: ${students.error.message}`);
  if (logRes.error) return nothing(`Reminders were skipped: ${logRes.error.message}`);

  const candidates = selectReminderCandidates({
    students,
    streaks,
    enabledYears,
    alreadySent: (logRes.data || []).map((l: any) => l.user_id),
    yesterday,
  });

  const mailer = options.mailer || createMailer();
  const result = { sent: 0, failed: 0, alreadySolved: 0, partial: false };

  const remind = async (student: (typeof candidates)[number]) => {
    // They may have solved something today without opening the site.
    await verifyUserTasks(supabase, student).catch(() => null);
    const streak = await recalculateUserStreak(supabase, student.id).catch(() => null);
    if (!streak) {
      result.failed++;
      return;
    }
    if (!isStreakAtRisk(streak, yesterday)) {
      result.alreadySolved++;
      return;
    }

    // The unique log row is what guarantees one email per student per day.
    const logRow = { user_id: student.id, kind: STREAK_REMINDER, sent_on: today };
    const { error: claimError } = await supabase.from('email_log').insert(logRow);
    if (claimError) return;

    try {
      const { data: tasks } = await supabase
        .from('tasks')
        .select('platform, problem_slug_or_id')
        .eq('assigned_to', student.id)
        .eq('status', 'Pending')
        .order('assigned_date', { ascending: false })
        .limit(3);
      const mail = buildStreakEmail({
        name: student.full_name,
        streak: streak.current_streak,
        tasks: tasks || [],
        appUrl: options.appUrl,
      });
      await mailer.send({ to: student.email, ...mail });
      result.sent++;
    } catch (err: any) {
      result.failed++;
      console.error(`[Reminders] Could not email ${student.id}:`, err?.message || err);
      await supabase.from('email_log').delete().match(logRow);
    }
  };

  const BATCH = 4;
  for (let i = 0; i < candidates.length; i += BATCH) {
    if (Date.now() >= deadline) {
      result.partial = true;
      break;
    }
    await Promise.all(candidates.slice(i, i + BATCH).map(remind));
  }
  if (!options.mailer) mailer.close();

  return { ...result, message: `Sent ${result.sent} streak reminder(s) to year(s) ${enabledYears.join(', ')}.` };
}
