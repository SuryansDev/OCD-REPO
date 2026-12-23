import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildStreakEmail, selectReminderCandidates } from '@/lib/reminders';
import { sendStreakReminders } from '@/lib/server/reminderJob';
import { createFakeSupabase } from './fakeSupabase';

const student = (id: string, year = '1', over = {}) => ({
  id, year, full_name: `${id} Kumar`, email: `${id}@x.in`, role: 'user', approval_status: 'approved',
  roll_number: '1', cf_handle: null, lc_handle: null, ...over,
}) as any;

describe('who is reminded', () => {
  const base = { alreadySent: [], yesterday: '2026-12-22' };
  const atRisk = (user_id: string) => ({ user_id, current_streak: 5, last_solve_date: '2026-12-22' });

  it('nobody while every year is off', () => {
    expect(selectReminderCandidates({ ...base, students: [student('a')], streaks: [atRisk('a')], enabledYears: [] })).toEqual([]);
  });

  it('only years that are switched on', () => {
    const students = [student('a', '1'), student('b', '2')];
    const picked = selectReminderCandidates({ ...base, students, streaks: [atRisk('a'), atRisk('b')], enabledYears: ['2'] });
    expect(picked.map((s) => s.id)).toEqual(['b']);
  });

  it('only streaks that end tonight', () => {
    const students = ['safe', 'none', 'lost', 'risk'].map((id) => student(id));
    const streaks = [
      { user_id: 'safe', current_streak: 5, last_solve_date: '2026-12-23' },
      { user_id: 'lost', current_streak: 0, last_solve_date: '2026-12-20' },
      atRisk('risk'),
    ];
    expect(selectReminderCandidates({ ...base, students, streaks, enabledYears: ['1'] }).map((s) => s.id)).toEqual(['risk']);
  });

  it('not twice, and not deactivated accounts', () => {
    const students = [student('done'), student('gone', '1', { approval_status: 'rejected' })];
    const streaks = [atRisk('done'), atRisk('gone')];
    expect(selectReminderCandidates({ ...base, students, streaks, enabledYears: ['1'], alreadySent: ['done'] })).toEqual([]);
  });
});

describe('the evening job', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2026-12-23T20:00:00+05:30')));
  afterEach(() => void vi.useRealTimers());

  const done = (who: string, id: number) => ({
    id, assigned_to: who, status: 'Completed', platform: 'CSES', problem_slug_or_id: '1068', completed_at: '2026-12-22T10:00:00Z',
  });
  const setup = (settings: any[]) => {
    const sent: any[] = [];
    const db = createFakeSupabase({
      email_settings: settings, email_log: [], user_stats: [],
      users: [student('a', '1'), student('b', '2')], tasks: [done('a', 1), done('b', 2)],
    });
    const mailer = { send: vi.fn(async (m: any) => void sent.push(m.to)), close: vi.fn() } as any;
    return { db, sent, mailer, run: () => sendStreakReminders(db, { budgetMs: 5000, appUrl: 'https://ocd.test', mailer }) };
  };
  const off = ['1', '2', '3', '4'].map((year) => ({ year, enabled: false }));

  it('sends nothing with the default settings', async () => {
    const { run, sent } = setup(off);
    await run();
    expect(sent).toEqual([]);
  });

  it('sends nothing when the settings cannot be read', async () => {
    const { db, run, sent } = setup([{ year: '1', enabled: true }]);
    db.failNext('email_settings.select');
    await run();
    expect(sent).toEqual([]);
  });

  it('emails only the switched-on year', async () => {
    const { run, sent } = setup([{ year: '1', enabled: true }, { year: '2', enabled: false }]);
    expect((await run()).sent).toBe(1);
    expect(sent).toEqual(['a@x.in']);
  });

  it('does not email twice in one day', async () => {
    const { run, sent } = setup([{ year: '1', enabled: true }]);
    await run();
    await run();
    expect(sent).toEqual(['a@x.in']);
  });

  it('can retry a student whose email failed', async () => {
    const { run, sent, mailer } = setup([{ year: '1', enabled: true }]);
    mailer.send.mockRejectedValueOnce(new Error('smtp down'));
    expect((await run()).failed).toBe(1);
    await run();
    expect(sent).toEqual(['a@x.in']);
  });
});

describe('the email', () => {
  it('escapes names and links to the pending tasks', () => {
    const mail = buildStreakEmail({
      name: '<b>Asha</b> Rao', streak: 9, appUrl: 'https://ocd.test/', tasks: [{ platform: 'Codeforces', problem_slug_or_id: '1903A' }],
    });
    expect(mail.subject).toContain('9-day');
    expect(mail.html).not.toContain('<b>Asha');
    expect(mail.html).toContain('https://codeforces.com/problemset/problem/1903/A');
    expect(mail.text).toContain('https://ocd.test/dashboard');
  });
});
