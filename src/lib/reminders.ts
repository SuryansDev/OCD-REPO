import { formatProblemTitle, getTaskLink } from './taskParser';
import type { Task, UserProfile } from './types';

export const REMINDER_YEARS = ['1', '2', '3', '4'] as const;
export const STREAK_REMINDER = 'streak_at_risk';

type Student = Pick<UserProfile, 'id' | 'full_name' | 'email' | 'year' | 'role' | 'approval_status' | 'cf_handle' | 'lc_handle'>;
type Streak = { user_id: string; current_streak?: number; last_solve_date?: string | null; safe_today?: boolean };

/**
 * The streak is alive, but only until midnight: nothing solved today, a task is open
 * and no freeze is left. After a day that was kept, the last solve is older than yesterday.
 */
export function isStreakAtRisk(streak: Omit<Streak, 'user_id'> | undefined, yesterday: string): boolean {
  return Boolean(
    streak &&
      (streak.current_streak || 0) > 0 &&
      streak.last_solve_date &&
      streak.last_solve_date <= yesterday &&
      !streak.safe_today
  );
}

/** Students who should be reminded. A year that is not switched on is never included. */
export function selectReminderCandidates(input: {
  students: Student[];
  streaks: Streak[];
  enabledYears: string[];
  alreadySent: string[];
  yesterday: string;
}): Student[] {
  const enabled = new Set(input.enabledYears);
  const sent = new Set(input.alreadySent);
  const streaks = new Map(input.streaks.map((s) => [s.user_id, s]));
  return input.students.filter(
    (s) =>
      s.role !== 'admin' &&
      s.approval_status === 'approved' &&
      Boolean(s.email) &&
      enabled.has(String(s.year)) &&
      !sent.has(s.id) &&
      isStreakAtRisk(streaks.get(s.id), input.yesterday)
  );
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function buildStreakEmail(input: {
  name: string;
  streak: number;
  tasks: Array<Pick<Task, 'platform' | 'problem_slug_or_id'>>;
  appUrl: string;
}) {
  const firstName = (input.name || '').trim().split(/\s+/)[0] || 'there';
  const days = `${input.streak}-day`;
  const dashboard = `${input.appUrl.replace(/\/+$/, '')}/dashboard`;
  const tasks = input.tasks.slice(0, 3).map((t) => ({
    title: formatProblemTitle(t.problem_slug_or_id, t.platform),
    platform: t.platform,
    link: getTaskLink(t),
  }));

  const subject = `Your ${days} streak ends at midnight`;
  const text = [
    `Hi ${firstName},`,
    '',
    `You haven't solved an assigned problem today. Solve one before midnight to keep your ${days} streak.`,
    ...(tasks.length ? ['', 'Waiting for you:', ...tasks.map((t) => `- ${t.title} (${t.platform}): ${t.link}`)] : []),
    '',
    `Already solved one? Open your dashboard and it will be counted: ${dashboard}`,
    '',
    'OCD, Open Code Developers',
  ].join('\n');

  const taskRows = tasks
    .map(
      (t) => `<tr><td style="padding:12px 16px;border-top:1px solid #e2e6f0">
        <a href="${escapeHtml(t.link)}" style="color:#4263eb;font-weight:600;text-decoration:none">${escapeHtml(t.title)}</a>
        <span style="color:#64748b;font-size:13px"> &middot; ${escapeHtml(t.platform)}</span></td></tr>`
    )
    .join('');

  const html = `<!doctype html><html><body style="margin:0;background:#f1f3f9;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#12141f">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:16px;overflow:hidden">
      <tr><td style="background:#ea580c;padding:28px 24px;color:#fff">
        <div style="font-size:48px;line-height:1;font-weight:900">${input.streak} &#128293;</div>
        <div style="font-size:18px;font-weight:700;margin-top:8px">Your streak ends at midnight</div>
      </td></tr>
      <tr><td style="padding:24px;font-size:15px;line-height:1.6">
        <p style="margin:0 0 16px">Hi ${escapeHtml(firstName)},</p>
        <p style="margin:0 0 20px">You haven't solved an assigned problem today. Solve one before midnight to keep your ${days} streak.</p>
        ${taskRows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e6f0;border-top:0;border-radius:12px;margin-bottom:20px">${taskRows}</table>` : ''}
        <a href="${escapeHtml(dashboard)}" style="display:inline-block;background:#4263eb;color:#fff;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:12px">Open my dashboard</a>
        <p style="margin:20px 0 0;color:#64748b;font-size:13px">Already solved one? Open your dashboard and it will be counted.</p>
      </td></tr>
    </table>
    <p style="color:#64748b;font-size:12px;margin:16px 0 0">OCD, Open Code Developers</p>
  </td></tr></table></body></html>`;

  return { subject, text, html };
}
