import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assignToStudents } from '@/lib/assign';
import {
  executeDailySync,
  expireStreaks,
  rollOutDueTasks,
  syncAllUserStreaksFromDB,
  syncSingleUserStats,
} from '@/lib/syncEngine';
import { createFakeSupabase } from './fakeSupabase';
import { skipWaiting } from './judges';

vi.mock('@/lib/platformFetch', async (original) => ({
  ...(await original<typeof import('@/lib/platformFetch')>()),
  scheduleCFCall: (run: any) => run(),
  scheduleAtCoderCall: (run: any) => run(),
}));

// Wednesday, 19:30 IST
const NOW = '2026-12-30T14:00:00.000Z';
const TODAY = '2026-12-30';

const reply = (body: any, status = 200) => new Response(JSON.stringify(body), { status });
const htmlError = () => new Response('<html>Bad gateway</html>', { status: 502 });
const notFound = (handle: string) => reply({ status: 'FAILED', comment: `handles: User with handle ${handle} not found` }, 400);

const lcUser = (over = {}) => ({
  data: {
    matchedUser: { submitStats: { acSubmissionNum: [{ difficulty: 'All', count: 50 }] } },
    userContestRanking: { rating: 1600, globalRanking: 9 },
    userContestRankingHistory: [],
    recentAcSubmissionList: [],
    ...over,
  },
});

/** The judges, each answered by a function. Counts what Codeforces was asked. */
function stub({ info, rating, status, lc }: Partial<Record<'info' | 'rating' | 'status' | 'lc', (handle: string) => Response>> = {}) {
  const asked = { info: 0, rating: 0, status: 0, lc: 0 };
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: any) => {
    const url = new URL(String(input));
    if (url.hostname === 'leetcode.com') {
      asked.lc++;
      return lc ? lc(JSON.parse(init.body).variables.username) : reply(lcUser());
    }
    if (url.pathname.endsWith('user.info')) {
      asked.info++;
      const handles = url.searchParams.get('handles')!;
      return info ? info(handles) : reply({ status: 'OK', result: handles.split(';').map((handle) => ({ handle, rating: 1500, maxRating: 1600 })) });
    }
    if (url.pathname.endsWith('user.rating')) {
      asked.rating++;
      return rating ? rating(url.searchParams.get('handle')!) : reply({ status: 'OK', result: [] });
    }
    asked.status++;
    return status ? status(url.searchParams.get('handle')!) : reply({ status: 'OK', result: [] });
  }));
  return asked;
}

const user = (id: string, over = {}) => ({ id, full_name: id, email: `${id}@x.in`, role: 'user', approval_status: 'approved', year: '1', roll_number: `r-${id}`, cf_handle: `${id}_cf`, lc_handle: `${id}_lc`, atcoder_handle: null, ...over });
const SAVED = {
  cf_rating: 1400, cf_max_rating: 1450, cf_total_solved: 200, cf_latest_contest_name: 'Round 1', cf_latest_contest_rank: 7, cf_latest_contest_rating: 1400, cf_latest_contest_date: '2026-12-01T00:00:00.000Z',
  lc_rating: 1700, lc_total_solved: 300, lc_latest_contest_name: 'Weekly 1', lc_latest_contest_rank: 8, lc_latest_contest_rating: 1700, lc_latest_contest_solved: 3, lc_latest_contest_date: '2026-12-02T00:00:00.000Z',
};
const stats = (user_id: string, over = {}) => ({ id: user_id, user_id, current_streak: 0, max_streak: 0, last_solve_date: null, synced_at: '2026-12-28T20:00:00.000Z', cf_status: 'ok', lc_status: 'ok', ...SAVED, ...over });
const task = (id: number, over = {}) => ({ id, assigned_to: 'ann', assigned_by: 'boss', platform: 'Codeforces', problem_slug_or_id: '1900A', status: 'Pending', assigned_date: TODAY, created_at: `${TODAY}T06:00:00.000Z`, completed_at: null, ...over });

const UNIQUE_TASK = { tasks: [{ name: 'idx_tasks_unique_student_problem_date', columns: ['assigned_to', 'platform', 'problem_slug_or_id', 'assigned_date'] }] };
const open = (tables: any = {}, options: any = {}) =>
  createFakeSupabase(
    { users: [user('ann')], user_stats: [stats('ann')], tasks: [], rounds: [], round_problems: [], round_participants: [], judge_submissions: [], round_handles: [], round_results: [], solved_problems: [], mentorships: [], scheduled_tasks: [], sheet_schedules: [], ...tables },
    options
  );
type Db = ReturnType<typeof open>;
const statsOf = (db: Db, id = 'ann') => db.tables.user_stats.find((s) => s.user_id === id)!;
const pick = (row: any, prefix: string) => Object.fromEntries(Object.keys(SAVED).filter((k) => k.startsWith(prefix)).map((k) => [k, row[k]]));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  skipWaiting();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ratings when a platform is down', () => {
  const ways: Record<string, (db: Db) => Promise<unknown>> = {
    'the daily sync': (db) => executeDailySync({ supabaseClient: db }),
    'the sync of one student': (db) => syncSingleUserStats(db, 'ann'),
  };

  for (const [name, run] of Object.entries(ways)) {
    it(`keeps the Codeforces numbers in ${name}`, async () => {
      const outages = [htmlError, () => { throw new TypeError('fetch failed'); }, () => reply({ status: 'FAILED', comment: 'Call limit exceeded' }, 503)];
      for (const info of outages) {
        stub({ info });
        const db = open();
        await run(db);
        expect(pick(statsOf(db), 'cf_')).toEqual(pick(SAVED, 'cf_'));
        expect(statsOf(db)).toMatchObject({ cf_status: 'error', lc_status: 'ok', lc_rating: 1600, lc_total_solved: 50 });
      }
    });

    it(`keeps the LeetCode numbers in ${name}`, async () => {
      const outages = [htmlError, () => new Response('not json'), () => reply({ data: { matchedUser: null }, errors: [{ message: 'Internal server error' }] })];
      for (const lc of outages) {
        stub({ lc });
        const db = open();
        await run(db);
        expect(pick(statsOf(db), 'lc_')).toEqual(pick(SAVED, 'lc_'));
        expect(statsOf(db)).toMatchObject({ lc_status: 'error', cf_rating: 1500 });
      }
    });
  }

  it('keeps only the part that is missing', async () => {
    stub({ status: htmlError, rating: htmlError });
    const db = open();
    await syncSingleUserStats(db, 'ann');
    expect(statsOf(db)).toMatchObject({ cf_rating: 1500, cf_max_rating: 1600, cf_total_solved: 200, cf_latest_contest_name: 'Round 1', cf_status: 'ok' });
  });

  it('answers with the kept numbers too', async () => {
    stub({ info: htmlError });
    const result: any = await syncSingleUserStats(open(), 'ann');
    expect(result.stats).toMatchObject({ cf_rating: 1400, cf_total_solved: 200, lc_rating: 1600 });
  });

  it('clears them for a handle that does not exist or was removed', async () => {
    stub({ info: notFound, lc: () => reply({ data: { matchedUser: null }, errors: [{ message: 'That user does not exist.' }] }) });
    const db = open();
    await syncSingleUserStats(db, 'ann');
    expect(statsOf(db)).toMatchObject({ cf_rating: 0, cf_total_solved: 0, cf_latest_contest_name: null, cf_status: 'private_or_not_found', lc_rating: 0, lc_status: 'private_or_not_found' });

    stub();
    const without = open({ users: [user('ann', { cf_handle: null, lc_handle: null })] });
    await syncSingleUserStats(without, 'ann');
    expect(statsOf(without)).toMatchObject({ cf_rating: 0, cf_status: 'missing', lc_rating: 0, lc_status: 'missing' });
  });

  it('forgets the last contest of a handle that took part in none', async () => {
    stub();
    const db = open();
    await syncSingleUserStats(db, 'ann');
    expect(statsOf(db)).toMatchObject({ cf_rating: 1500, cf_latest_contest_name: null, cf_latest_contest_rank: null });
  });

  it('takes the newest LeetCode contest, in whatever order they come', async () => {
    const contest = (title: string, startTime: number) => ({ attended: true, rating: startTime, ranking: 1, problemsSolved: 2, contest: { title, startTime } });
    stub({ lc: () => reply(lcUser({ userContestRankingHistory: [contest('New', 2000), contest('Old', 1000)] })) });
    const db = open();
    await syncSingleUserStats(db, 'ann');
    expect(statsOf(db).lc_latest_contest_name).toBe('New');
  });
});

describe('asking Codeforces about many students', () => {
  const many = (n: number) => {
    const ids = Array.from({ length: n }, (_, i) => `s${String(i).padStart(3, '0')}`);
    return { users: ids.map((id) => user(id)), user_stats: ids.map((id) => stats(id)) };
  };

  it('asks a few times when it is down, and still syncs everybody', async () => {
    for (const info of [htmlError, () => { throw new TypeError('fetch failed'); }]) {
      const asked = stub({ info });
      const db = open(many(75));
      const result = await executeDailySync({ supabaseClient: db });
      expect(asked.info).toBeLessThanOrEqual(6);
      expect(result).toMatchObject({ synced: 75, partial: false });
      expect(db.tables.user_stats.every((s) => s.cf_rating === 1400 && s.lc_rating === 1600 && s.cf_status === 'error')).toBe(true);
    }
  });

  it('finds the one wrong handle among many', async () => {
    stub({ info: (handles) => (handles.split(';').includes('s007_cf') ? notFound('s007_cf') : reply({ status: 'OK', result: handles.split(';').map((handle) => ({ handle, rating: 1500 })) })) });
    const db = open(many(30));
    await executeDailySync({ supabaseClient: db });
    expect(statsOf(db, 's007')).toMatchObject({ cf_rating: 0, cf_status: 'private_or_not_found' });
    expect(db.tables.user_stats.filter((s) => s.cf_rating === 1500)).toHaveLength(29);
  });

  it('does not save somebody whom the end of the time cut off', async () => {
    // The answer about the contests takes longer than the sync may
    stub({ rating: () => { vi.setSystemTime(Date.now() + 60_000); throw new DOMException('aborted', 'AbortError'); } });
    const db = open({ tasks: [task(1), task(2, { problem_slug_or_id: '1', platform: 'CSES', status: 'Completed', completed_at: `${TODAY}T10:00:00.000Z` })] });
    const result = await executeDailySync({ supabaseClient: db, maxExecutionMs: 50_000 });
    expect(result).toMatchObject({ synced: 0, partial: true });
    expect(statsOf(db)).toMatchObject({ synced_at: '2026-12-28T20:00:00.000Z', ...SAVED, current_streak: 1 });
  });
});

describe('scheduled questions', () => {
  const scheduled = (over = {}) => ({ id: 1, mentor_id: 'mia', platform: 'Codeforces', problem_slug_or_id: '1800A', scheduled_date: TODAY, status: 'pending', target_year: null, rolled_out_at: null, ...over });
  const cohort = { mentorships: [{ mentor_id: 'mia', mentee_id: 'ann' }, { mentor_id: 'mia', mentee_id: 'bob' }] };
  const people = { users: [user('ann'), user('bob'), user('cat'), user('mia', { role: 'user', year: '3' })] };
  const given = (db: Db) => db.tables.tasks.map((t) => t.assigned_to).sort();

  it('are tried again when they could not be saved or read', async () => {
    for (const failing of ['tasks.insert', 'tasks.select', 'mentorships.select', 'users.select']) {
      const db = open({ ...people, ...cohort, scheduled_tasks: [scheduled()] });
      db.failNext(failing);
      const first = await rollOutDueTasks(db);
      expect(first, failing).toMatchObject({ rolledOutCount: 0, totalTasksCreated: 0, errors: [expect.stringContaining('simulated failure')] });
      expect(db.tables.scheduled_tasks[0], failing).toMatchObject({ status: 'pending', rolled_out_at: null });

      expect(await rollOutDueTasks(db)).toMatchObject({ rolledOutCount: 1, totalTasksCreated: 2, errors: [] });
      expect(given(db)).toEqual(['ann', 'bob']);
      expect(db.tables.scheduled_tasks[0].status).toBe('rolled_out');
    }
  });

  it('go only to active mentees, and once', async () => {
    const db = open({ users: [user('ann'), user('bob', { approval_status: 'rejected' })], ...cohort, scheduled_tasks: [scheduled()] });
    await Promise.all([rollOutDueTasks(db), rollOutDueTasks(db)]);
    expect(given(db)).toEqual(['ann']);
  });

  it('reach a whole year, also beyond 1,000 students', async () => {
    const ids = Array.from({ length: 1100 }, (_, i) => `s${String(i).padStart(4, '0')}`);
    const db = open({ users: [...ids.map((id) => user(id)), user('old', { year: '2' })], scheduled_tasks: [scheduled({ target_year: '1' })] });
    await rollOutDueTasks(db);
    expect(db.tables.tasks).toHaveLength(1100);
    expect(given(db)).not.toContain('old');
  });

  it('take a year from the text only when the mentor may choose one', async () => {
    const old = scheduled({ problem_slug_or_id: '1800A::year:all' });
    const mentor = open({ ...people, ...cohort, scheduled_tasks: [old] });
    await rollOutDueTasks(mentor);
    expect(given(mentor)).toEqual(['ann', 'bob']);
    expect(mentor.tables.tasks[0].problem_slug_or_id).toBe('1800A');

    const staff = open({ users: [user('ann'), user('cat'), user('mia', { role: 'common_mentor' })], ...cohort, scheduled_tasks: [{ ...old, status: 'pending' }] });
    await rollOutDueTasks(staff);
    expect(given(staff)).toEqual(['ann', 'cat', 'mia']);
  });
});

describe('giving a problem to students', () => {
  const assignment = { assigned_by: 'mia', platform: 'Codeforces' as const, problem_slug_or_id: '1900A', assigned_date: TODAY };

  it('still reaches the others when one of them gets it in the same moment', async () => {
    const db = open({}, { unique: UNIQUE_TASK });
    const from = db.from;
    let meanwhile = true;
    const racing = { ...db, from: (table: string) => {
      const query = from(table);
      const insert = query.insert;
      query.insert = (rows: any) => {
        if (meanwhile) db.tables.tasks.push(task(1));
        meanwhile = false;
        return insert(rows);
      };
      return query;
    } };
    expect(await assignToStudents(racing, assignment, ['ann', 'bob', 'bob'])).toBe(1);
    expect(db.tables.tasks.map((t) => t.assigned_to).sort()).toEqual(['ann', 'bob']);
  });
});

describe('saving the streaks of everybody', () => {
  const solved = { tasks: [task(1), task(2, { problem_slug_or_id: '1901A', status: 'Completed', completed_at: `${TODAY}T10:00:00.000Z` })] };

  it('leaves alone what a sync saved in the meantime', async () => {
    const db = open(solved);
    const before = structuredClone(db.tables.user_stats);
    Object.assign(statsOf(db), { cf_rating: 1999, synced_at: NOW });
    await syncAllUserStreaksFromDB(db, { preloadedStats: before });
    expect(statsOf(db)).toMatchObject({ cf_rating: 1999, synced_at: NOW, current_streak: 1, last_solve_date: TODAY });
  });

  it('says what could not be saved, and does not take a failed read for nobody', async () => {
    const db = open(solved);
    db.failNext('user_stats.upsert');
    expect(await syncAllUserStreaksFromDB(db)).toMatchObject({ updated: 0, errors: ['Streaks: simulated failure'] });
    db.failNext('users.select');
    await expect(syncAllUserStreaksFromDB(db)).rejects.toThrow('simulated failure');
  });

  it('does not end a streak that a solve has just continued', async () => {
    const old = stats('ann', { current_streak: 1, max_streak: 1, last_solve_date: '2026-12-25' });
    const db = open({ user_stats: [{ ...old, current_streak: 1, last_solve_date: TODAY }], tasks: [task(1, { assigned_date: '2026-12-25', created_at: '2026-12-25T06:00:00.000Z' })] });
    await expireStreaks(db, [old]);
    expect(statsOf(db)).toMatchObject({ current_streak: 1, last_solve_date: TODAY });
  });
});
