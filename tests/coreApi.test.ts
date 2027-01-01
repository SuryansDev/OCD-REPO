import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as runCron, maxDuration as cronLimit } from '@/app/api/cron/sync/route';
import { GET as getDashboard } from '@/app/api/dashboard/route';
import { GET as getLeaderboard, maxDuration as leaderboardLimit } from '@/app/api/leaderboard/sync/route';
import { PATCH as changeSheet, POST as startSheet } from '@/app/api/sheets/route';
import { POST as postTask } from '@/app/api/tasks/route';
import { POST as schedule } from '@/app/api/tasks/schedule/route';
import { POST as selfCheck } from '@/app/api/tasks/self-check/route';
import { GET as getAnalytics, maxDuration as analyticsLimit } from '@/app/api/users/profile/analytics/route';
import { GET as getProfile, POST as saveProfile } from '@/app/api/users/profile/route';
import { createMailer } from '@/lib/server/mailer';
import { rollOutSheets } from '@/lib/sheets';
import { createFakeSupabase } from './fakeSupabase';
import { skipWaiting } from './judges';

let viewer: any;
let cronClient: any;
const transport = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({ default: { createTransport: transport } }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminSupabaseClient: () => cronClient }));
vi.mock('@/lib/server/viewer', async (original) => ({
  ...(await original<typeof import('@/lib/server/viewer')>()),
  getViewer: async () => ({ viewer }),
}));
vi.mock('@/lib/platformFetch', async (original) => ({
  ...(await original<typeof import('@/lib/platformFetch')>()),
  scheduleCFCall: (run: any) => run(),
  scheduleAtCoderCall: (run: any) => run(),
}));

const TODAY = '2026-12-30';
const user = (id: string, over = {}) => ({ id, full_name: id, email: `${id}@x.in`, contact_number: `phone-${id}`, role: 'user', approval_status: 'approved', year: '1', branch: 'CSE', roll_number: `r-${id}`, cf_handle: null, lc_handle: null, created_at: '2026-01-01T00:00:00.000Z', just_promoted: true, ...over });
const PEOPLE = () => [user('ann'), user('bob'), user('mia', { role: 'common_mentor' }), user('new', { approval_status: 'pending' }), user('gone', { approval_status: 'rejected' }), user('boss', { role: 'admin' })];
const open = (tables: any = {}) =>
  createFakeSupabase({ users: PEOPLE(), user_stats: [], tasks: [], mentorships: [], scheduled_tasks: [], sheet_schedules: [], judge_submissions: [], ...tables });
type Db = ReturnType<typeof open>;

const as = (db: Db, id: string) => {
  const profile = db.tables.users.find((u) => u.id === id)!;
  viewer = { profile, isAdmin: profile.role === 'admin', isCommonMentor: profile.role === 'common_mentor', admin: db };
};
const call = async (route: (request: NextRequest) => Promise<Response>, { body, query = '', headers }: { body?: any; query?: string; headers?: Record<string, string> } = {}) => {
  const response = await route(new NextRequest(`http://ocd.test/api${query}`, body === undefined ? { headers } : { method: 'POST', body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T14:00:00.000Z`) });
  skipWaiting();
  vi.stubEnv('VERCEL', '1');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 502 })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('assigning a question', () => {
  const link = 'https://codeforces.com/problemset/problem/1800/A';

  it('refuses days that do not exist and unknown years', async () => {
    vi.setSystemTime(new Date('2027-02-10T14:00:00.000Z'));
    const db = open();
    as(db, 'mia');
    expect((await call(schedule, { body: { link, target_year: 'all', scheduled_date: '2027-02-30' } })).status).toBe(400);
    expect((await call(startSheet, { body: { ratings: [800], target_year: 'all', start_date: '2027-02-30' } })).status).toBe(400);
    expect((await call(schedule, { body: { link, target_year: '7' } })).body.error).toBe('Unknown year.');
    for (const route of [schedule, postTask]) expect((await call(route, { body: null })).status).toBe(400);
    expect([...db.tables.tasks, ...db.tables.scheduled_tasks, ...db.tables.sheet_schedules]).toEqual([]);
  });

  it('may be for a year and for the own mentees on the same day, but each only once', async () => {
    const db = open({ mentorships: [{ mentor_id: 'mia', mentee_id: 'ann' }] });
    as(db, 'mia');
    const send = (target_year?: string) => call(schedule, { body: { link, target_year, scheduled_date: '2027-01-05' } });
    expect([(await send('1')).status, (await send()).status, (await send('1')).status, (await send()).status]).toEqual([200, 200, 400, 400]);
  });

  it('works the same at both addresses, and does not add to what it could not read', async () => {
    const db = open();
    as(db, 'mia');
    db.failNext('tasks.select');
    expect((await call(schedule, { body: { link, target_year: 'all' } })).status).toBe(500);
    expect(db.tables.tasks).toEqual([]);
    expect((await call(postTask, { body: { link, target_year: 'all' } })).body).toMatchObject({ count: 3 });
    expect((await call(schedule, { body: { link, target_year: 'all' } })).body).toMatchObject({ count: 0 });
  });
});

describe('ticking off a task by hand', () => {
  const video = (over = {}) => ({ id: 1, assigned_to: 'ann', platform: 'YouTube', problem_slug_or_id: 'x', status: 'Completed', assigned_date: '2026-12-28', created_at: '2026-12-28T06:00:00.000Z', completed_at: '2026-12-28T10:00:00.000Z', ...over });

  it('keeps the day when an old tab ticks it again', async () => {
    const db = open({ tasks: [video()] });
    as(db, 'ann');
    const { status, body } = await call(selfCheck, { body: { taskId: 1, completed: true } });
    expect(status).toBe(200);
    expect(body.task).toMatchObject({ status: 'Completed', completed_at: '2026-12-28T10:00:00.000Z' });
    expect(db.tables.user_stats[0].last_solve_date).toBe('2026-12-28');
  });

  it('ticks, unticks and refuses the others as before', async () => {
    const db = open({ tasks: [video({ status: 'Pending', completed_at: null }), video({ id: 2, assigned_to: 'bob' }), video({ id: 3, platform: 'Codeforces' })] });
    as(db, 'ann');
    expect((await call(selfCheck, { body: { taskId: 1, completed: true } })).body.task).toMatchObject({ status: 'Completed', completed_at: `${TODAY}T14:00:00.000Z` });
    expect((await call(selfCheck, { body: { taskId: 1, completed: false } })).body.task).toMatchObject({ status: 'Pending', completed_at: null });
    for (const taskId of [2, 3]) expect((await call(selfCheck, { body: { taskId, completed: false } })).status).toBe(403);
  });
});

describe('profiles', () => {
  const read = async (db: Db, viewerId: string, id: string) => {
    as(db, viewerId);
    return [await call(getProfile, { query: `?id=${id}` }), await call(getAnalytics, { query: `?userId=${id}` })];
  };

  it('of admins and of people who were not let in are only for admins', async () => {
    const db = open();
    for (const id of ['new', 'gone', 'boss']) {
      for (const member of ['ann', 'mia']) expect((await read(db, member, id)).map((r) => r.status), id).toEqual([404, 404]);
      expect((await read(db, 'boss', id)).map((r) => r.status), id).toEqual([200, 200]);
    }
  });

  it('show members how to reach each other, and nothing internal', async () => {
    const db = open();
    for (const member of ['ann', 'mia']) {
      const [plain, analytics] = await read(db, member, 'bob');
      for (const shown of [plain.body.user, analytics.body.targetUser]) {
        expect(shown).toEqual({ id: 'bob', full_name: 'bob', email: 'bob@x.in', contact_number: 'phone-bob', role: 'user', approval_status: 'approved', year: '1', branch: 'CSE', roll_number: 'r-bob', cf_handle: null, lc_handle: null, created_at: '2026-01-01T00:00:00.000Z' });
      }
    }
    expect((await read(db, 'bob', 'bob'))[0].body.user).toHaveProperty('just_promoted');
  });

  it('keep what was not sent, and refuse what makes no sense', async () => {
    const db = open({ users: [user('ann', { cf_handle: 'ann_cf', lc_handle: 'ann_lc' })] });
    as(db, 'ann');
    expect((await call(saveProfile, { body: { contact_number: ' 12 ' } })).status).toBe(200);
    expect(db.tables.users[0]).toMatchObject({ cf_handle: 'ann_cf', lc_handle: 'ann_lc', contact_number: '12' });
    for (const body of [{ cf_handle: 5 }, { lc_handle: {} }, {}, [], 'text', { lc_handle: 'https://leetcode.com/problems/two-sum/' }]) {
      expect((await call(saveProfile, { body })).status, JSON.stringify(body)).toBe(400);
    }
    expect((await call(saveProfile, { body: { cf_handle: null, lc_handle: 'https://leetcode.com/u/new_lc' } })).status).toBe(200);
    expect(db.tables.users[0]).toMatchObject({ cf_handle: null, lc_handle: 'new_lc' });
  });

  it('do not keep the numbers of the old account while a judge is down', async () => {
    const saved = { user_id: 'ann', cf_rating: 1900, cf_max_rating: 2000, cf_total_solved: 800, cf_latest_contest_name: 'Round 1', lc_rating: 1700, lc_total_solved: 90, max_streak: 12, current_streak: 0 };
    const db = open({ users: [user('ann', { cf_handle: 'Old', lc_handle: 'ann_lc' })], user_stats: [saved] });
    as(db, 'ann');
    // The same account, written in another way
    await call(saveProfile, { body: { cf_handle: 'https://codeforces.com/profile/old', lc_handle: 'ann_lc' } });
    expect(db.tables.user_stats[0]).toMatchObject({ cf_rating: 1900, cf_total_solved: 800, lc_rating: 1700 });
    await call(saveProfile, { body: { cf_handle: 'new' } });
    expect(db.tables.user_stats[0]).toMatchObject({ cf_rating: 0, cf_max_rating: 0, cf_total_solved: 0, cf_latest_contest_name: null, cf_status: 'error', lc_rating: 1700, lc_total_solved: 90, max_streak: 12 });
  });

  it('are linked from a mentorship only when they can be opened', async () => {
    const db = open({ mentorships: ['ann', 'boss', 'gone'].map((id, n) => ({ id: n, mentor_id: id, mentee_id: 'bob', mentor: PEOPLE().find((u) => u.id === id) })) });
    const mentors = async (viewerId: string) => {
      as(db, viewerId);
      return (await call(getAnalytics, { query: '?userId=bob' })).body.mentorship.mentors;
    };
    expect((await mentors('bob')).map((m: any) => [m.id, m.has_profile])).toEqual([['ann', true], ['boss', false], ['gone', false]]);
    expect((await mentors('bob'))[0]).not.toHaveProperty('approval_status');
    expect((await mentors('boss')).every((m: any) => m.has_profile)).toBe(true);
  });

  it('do not blame the student for an error of LeetCode', async () => {
    const db = open({ users: [user('ann', { lc_handle: 'ann_lc' })] });
    as(db, 'ann');
    const answer = (message: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { matchedUser: null }, errors: [{ message }] }))));
    answer('Internal server error');
    expect((await call(getAnalytics, { query: '?refresh=true' })).body.leetcode.status).toBe('error');
    answer('That user does not exist.');
    expect((await call(getAnalytics, { query: '?refresh=true' })).body.leetcode.status).toBe('private_or_not_found');
  });

  it('are an error, not empty, when the tasks cannot be read', async () => {
    const db = open();
    as(db, 'ann');
    db.failNext('tasks.select');
    expect((await call(getAnalytics)).status).toBe(500);
  });
});

describe('the dashboard', () => {
  it('shows no request of somebody who was deactivated', async () => {
    const asked = (id: string, n: number) => ({ id: n, mentee_id: id, mentor_id: 'mia', status: 'pending', created_at: `2026-12-0${n}T00:00:00.000Z`, mentee: PEOPLE().find((u) => u.id === id) });
    const db = open({ mentorship_requests: [asked('ann', 1), asked('gone', 2), asked('boss', 3)] });
    as(db, 'mia');
    const { status, body } = await call(getDashboard);
    expect(status).toBe(200);
    expect(body.incomingRequests.map((r: any) => r.mentee_id)).toEqual(['boss', 'ann']);
    expect(body.incomingRequests[0].mentee).not.toHaveProperty('approval_status');
  });

  it("shows a mentor's mentees, without the deactivated ones", async () => {
    const mentee = (id: number, mentee_id: string) => ({ id, mentor_id: 'mia', mentee_id });
    const db = open({ mentorships: [mentee(1, 'ann'), mentee(2, 'gone'), mentee(3, 'boss'), mentee(4, 'bob')], mentorship_requests: [] });
    as(db, 'mia');
    const { status, body } = await call(getDashboard);
    expect(status).toBe(200);
    expect(body.mentees.map((m: any) => m.id)).toEqual(['ann', 'boss', 'bob']);
    expect(body.mentees[0]).toMatchObject({ full_name: 'ann', email: 'ann@x.in' });
    expect(body.mentees[0]).not.toHaveProperty('approval_status');
  });
});

describe('the leaderboard', () => {
  it('has everybody who was let in, also beyond 1,000', async () => {
    const many = Array.from({ length: 1100 }, (_, i) => user(`s${String(i).padStart(4, '0')}`));
    const db = open({ users: [...PEOPLE(), ...many] });
    as(db, 'ann');
    const { body } = await call(getLeaderboard);
    const ids = body.stats.map((s: any) => s.user.id);
    expect(ids).toHaveLength(1103);
    expect(ids).not.toContain('new');
    expect(ids).not.toContain('gone');
  });

  it('does not call somebody an issue who was not checked yet', async () => {
    const handles = { cf_handle: 'x', lc_handle: 'x' };
    const db = open({ users: [user('ann', handles), user('bob', handles), user('boss', { role: 'admin' })], user_stats: [{ id: 1, user_id: 'bob', lc_status: 'ok', cf_status: 'error' }] });
    as(db, 'boss');
    expect((await call(getLeaderboard)).body.issues.map((i: any) => i.user_id)).toEqual(['bob']);
  });

  it('is not empty when the users cannot be read', async () => {
    const db = open();
    as(db, 'ann');
    db.failNext('users.select');
    expect((await call(getLeaderboard)).status).toBe(500);
  });
});

describe('the scheduled sync', () => {
  it('ends before the server stops it', () => {
    expect([leaderboardLimit, cronLimit, analyticsLimit]).toEqual([60, 60, 60]);
  });

  it('answers without names or addresses, and says whether somebody is left', async () => {
    vi.stubEnv('CRON_SECRET', 'secret');
    cronClient = open({ users: [user('ann', { full_name: 'Ann Smith', cf_handle: 'ann_cf' })] });
    const { status, body } = await call(runCron, { headers: { authorization: 'Bearer secret' } });
    expect(status).toBe(200);
    expect(body).toMatchObject({ synced: 1, partial: false, issueCount: 1, errorCount: 0 });
    expect(JSON.stringify(body)).not.toMatch(/Ann Smith|@x\.in|ann_cf/);
    expect(body).not.toHaveProperty('issues');
    expect(body).not.toHaveProperty('errors');
  });
});

describe('the mail account', () => {
  it('is never used over an open line', () => {
    const options = (port: string) => {
      vi.stubEnv('SMTP_PORT', port);
      createMailer();
      return transport.mock.lastCall![0];
    };
    expect(options('587')).toMatchObject({ secure: false, requireTLS: true });
    expect(options('465')).toMatchObject({ secure: true, requireTLS: false });
  });
});

describe('sheets', () => {
  const sheet = (over = {}) => ({ id: 1, mentor_id: 'mia', sheet: 'CP31', rating: 800, target_year: 'all', start_date: TODAY, next_index: 0, last_rollout_date: null, status: 'active', ...over });

  it('stay cancelled when a rollout fails at the same time', async () => {
    const db = open({ sheet_schedules: [sheet()] });
    const from = db.from;
    const cancelling = { ...db, from: (table: string) => {
      if (table === 'tasks') {
        db.tables.sheet_schedules[0].status = 'cancelled';
        db.failNext('tasks.select');
      }
      return from(table);
    } };
    expect((await rollOutSheets(cancelling)).errors).toHaveLength(1);
    expect(db.tables.sheet_schedules[0]).toMatchObject({ status: 'cancelled', next_index: 0 });
  });

  it('try the last question again too', async () => {
    const db = open({ sheet_schedules: [sheet({ next_index: 30 })] });
    db.failNext('tasks.insert');
    await rollOutSheets(db);
    expect(db.tables.sheet_schedules[0]).toMatchObject({ status: 'active', next_index: 30 });
    expect(await rollOutSheets(db)).toMatchObject({ rolledOutCount: 1, errors: [] });
    expect(db.tables.sheet_schedules[0].status).toBe('completed');
  });

  it('know only their own actions', async () => {
    const db = open({ sheet_schedules: [sheet()] });
    as(db, 'mia');
    for (const body of [{ id: 1, action: 'constructor' }, null]) expect((await call(changeSheet, { body })).status).toBe(400);
  });
});
