import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSubmissionReport, reportSubmission, TOO_MANY_WAITING } from '@/lib/submissions';
import { verifyUserTasks } from '@/lib/verification';
import { createFakeSupabase } from './fakeSupabase';
import { atRow, cfRow, skipWaiting, stubJudges, UNIQUE } from './judges';

vi.mock('@/lib/platformFetch', async (original) => ({
  ...(await original<typeof import('@/lib/platformFetch')>()),
  scheduleCFCall: (run: any) => run(),
  scheduleAtCoderCall: (run: any) => run(),
}));

const NOW = '2026-12-30T10:00:00.000Z';
const me = { id: 'me', cf_handle: 'me_cf', lc_handle: null, atcoder_handle: 'me_at' };
const task = (id: number, platform: string, problem_slug_or_id: string, over = {}) => ({
  id, platform, problem_slug_or_id, assigned_to: 'me', status: 'Pending', assigned_date: '2026-12-30', created_at: '2026-12-30T00:05:00Z', completed_at: null, ...over,
});
const cf = (submission_id: string, problem_id = '1800A', verdict = 'AC') => ({ platform: 'Codeforces' as const, problem_id, submission_id, verdict });
const at = (submission_id: string, problem_id = 'abc300/abc300_a', verdict = 'AC') => ({ platform: 'AtCoder' as const, problem_id, submission_id, verdict });
const database = (tables: any = {}, options = {}) =>
  createFakeSupabase({ judge_submissions: [], tasks: [], user_stats: [], users: [{ ...me }], ...tables }, { unique: UNIQUE, ...options });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  skipWaiting();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('reading a report', () => {
  it('cleans the problem', () => {
    expect(readSubmissionReport(cf('12', '1800/a'))).toEqual(cf('12'));
    expect(readSubmissionReport({ ...at('12'), submission_id: 12, problem_id: 'ABC300/ABC300_A' })).toEqual(at('12'));
  });
  it.each([
    null, 'x', {}, { ...cf('1'), platform: 'LeetCode' }, cf('1', 'abc'), cf('0'), cf('-1'), cf('1 or 1'), cf('9'.repeat(30)),
    cf('1', '1800A', 'pending'), cf('1', '1800A', ''), { ...cf('1'), verdict: 'A'.repeat(50) }, { ...cf('1'), problem_id: ['1800A'] },
  ])('refuses %j', (body) => expect(readSubmissionReport(body)).toBeNull());
});

describe('a Codeforces submission', () => {
  it('completes the task at the time Codeforces says, and updates the streak', async () => {
    stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z'), cfRow(11, '4A', '2026-12-30T09:00:00Z')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A'), task(2, 'Codeforces', '4A')] });
    expect(await reportSubmission(db, me, cf('12'))).toMatchObject({ status: 'confirmed', verdict: 'AC', completed: 1, streak: { current_streak: 1 } });
    expect(db.tables.tasks[0]).toMatchObject({ status: 'Completed', completed_at: '2026-12-30T09:58:00.000Z' });
    expect(db.tables.tasks[1].status).toBe('Pending');
    expect(db.tables.judge_submissions).toMatchObject([{ user_id: 'me', verified: true, verdict: 'AC', submitted_at: '2026-12-30T09:58:00.000Z' }]);
  });

  it('changes nothing the second time, and does not ask again', async () => {
    const judges = stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] });
    await reportSubmission(db, me, cf('12'));
    const before = structuredClone(db.tables);
    expect(await reportSubmission(db, me, cf('12'))).toMatchObject({ status: 'confirmed', completed: 0, streak: null });
    expect(db.tables).toEqual(before);
    expect(judges.calls.cf).toBe(1);
  });

  it('completes the sheet problem when its Div. 2 copy was solved', async () => {
    stubJudges({ cf: [cfRow(12, '1828C', '2026-12-30T09:58:00Z', 'OK', 'Counting Orders')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1827A')] });
    expect(await reportSubmission(db, me, cf('12', '1828C'))).toMatchObject({ completed: 1 });
  });

  it('believes Codeforces, not the report', async () => {
    stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z', 'WRONG_ANSWER')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] });
    expect(await reportSubmission(db, me, cf('12'))).toMatchObject({ status: 'confirmed', verdict: 'WA', completed: 0 });
    expect(db.tables.tasks[0].status).toBe('Pending');
  });

  it.each(['TESTING', undefined])('waits while the verdict is %s', async (verdict) => {
    const judges = stubJudges();
    judges.cf = [{ ...cfRow(12, '1800A', '2026-12-30T09:58:00Z'), verdict }];
    const db = database();
    expect((await reportSubmission(db, me, cf('12'))).status).toBe('waiting');
    expect(db.tables.judge_submissions).toEqual([]);
  });

  it('rejects what is not there, and waits when it could be new', async () => {
    const judges = stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] });
    expect((await reportSubmission(db, me, cf('11'))).status).toBe('rejected');
    expect(judges.calls.cf).toBe(1);
    expect((await reportSubmission(db, me, cf('13'))).status).toBe('waiting');
    expect(judges.calls.cf).toBe(3);
    expect(db.tables.judge_submissions).toEqual([]);
    expect(db.tables.tasks[0].status).toBe('Pending');
  });

  it('counts once the late data of Codeforces has it', async () => {
    const judges = stubJudges();
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] });
    expect(await reportSubmission(db, me, cf('12'))).toMatchObject({ status: 'waiting', completed: 0 });
    judges.cf = [cfRow(12, '1800A', '2026-12-30T09:58:00Z')];
    expect(await reportSubmission(db, me, cf('12'))).toMatchObject({ status: 'confirmed', completed: 1 });
  });

  it('asks the judge for the verdict when the extension never saw one', async () => {
    stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] });
    const report = readSubmissionReport(cf('12', '1800A', 'PENDING'))!;
    expect(await reportSubmission(db, me, report)).toMatchObject({ status: 'confirmed', verdict: 'AC', completed: 1 });
  });

  it('rejects a real submission for another problem', async () => {
    stubJudges({ cf: [cfRow(12, '4A', '2026-12-30T09:58:00Z')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] });
    expect((await reportSubmission(db, me, cf('12'))).status).toBe('rejected');
    expect(db.tables.judge_submissions).toEqual([]);
  });

  it('waits when Codeforces is down, and asks for a handle when there is none', async () => {
    stubJudges().cfDown = true;
    expect((await reportSubmission(database(), me, cf('12'))).status).toBe('waiting');
    expect(await reportSubmission(database(), { ...me, cf_handle: '--' }, cf('12'))).toMatchObject({ status: 'rejected' });
  });

  it('still completes tasks before the migration has been run', async () => {
    stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z')] });
    const db = database({ tasks: [task(1, 'Codeforces', '1800A')] }, { missing: ['judge_submissions'] });
    expect(await reportSubmission(db, me, cf('12'))).toMatchObject({ status: 'confirmed', completed: 1 });
  });
});

describe('an AtCoder submission', () => {
  it('waits as a claim, then takes over what AtCoder says', async () => {
    const judges = stubJudges();
    const db = database({ tasks: [task(1, 'AtCoder', 'abc300/abc300_a')] });
    expect(await reportSubmission(db, me, at('77'))).toMatchObject({ status: 'waiting', completed: 0 });
    expect(db.tables.judge_submissions).toMatchObject([{ verified: false, verdict: 'AC', submitted_at: NOW }]);
    expect(db.tables.tasks[0].status).toBe('Pending');

    vi.setSystemTime(new Date('2026-12-30T10:04:00Z'));
    expect((await reportSubmission(db, me, at('77'))).status).toBe('waiting');
    expect(db.tables.judge_submissions).toMatchObject([{ submitted_at: NOW }]);

    judges.at = [atRow(77, 'abc300/abc300_a', '2026-12-30T09:59:00Z')];
    expect(await reportSubmission(db, me, at('77'))).toMatchObject({ status: 'confirmed', completed: 1 });
    expect(db.tables.judge_submissions).toMatchObject([{ verified: true, submitted_at: '2026-12-30T09:59:00.000Z' }]);
    expect(db.tables.tasks[0]).toMatchObject({ status: 'Completed', completed_at: '2026-12-30T09:59:00.000Z' });
  });

  it('believes AtCoder about the verdict', async () => {
    stubJudges({ at: [atRow(77, 'abc300/abc300_a', '2026-12-30T09:59:00Z', 'WA')] });
    const db = database({ tasks: [task(1, 'AtCoder', 'abc300/abc300_a')] });
    expect(await reportSubmission(db, me, at('77'))).toMatchObject({ status: 'confirmed', verdict: 'WA', completed: 0 });
    expect(db.tables.judge_submissions).toMatchObject([{ verdict: 'WA', verified: true }]);
  });

  it('drops a real submission that was for another problem', async () => {
    stubJudges({ at: [atRow(77, 'abc300/abc300_b', '2026-12-30T09:59:00Z')] });
    const db = database();
    expect((await reportSubmission(db, me, at('77'))).status).toBe('rejected');
    expect(db.tables.judge_submissions).toEqual([]);
  });

  it('drops a made-up one after a day, but only when AtCoder Problems answers', async () => {
    const judges = stubJudges();
    const db = database();
    await reportSubmission(db, me, at('77'));

    vi.setSystemTime(new Date('2026-12-31T10:00:01Z'));
    judges.atDown = true;
    expect((await reportSubmission(db, me, at('77'))).status).toBe('waiting');
    expect(db.tables.judge_submissions).toMatchObject([{ verified: false }]);

    judges.atDown = false;
    expect((await reportSubmission(db, me, at('77'))).status).toBe('rejected');
    expect(db.tables.judge_submissions).toEqual([]);
  });

  it('cannot be claimed for somebody else', async () => {
    stubJudges({ at: [atRow(77, 'abc300/abc300_a', '2026-12-30T09:59:00Z', 'AC', 'other_at')] });
    const db = database({ judge_submissions: [] });
    expect((await reportSubmission(db, me, at('77'))).status).toBe('waiting');
    // …and the claim does not stand in the way of whoever made it
    const other = { id: 'other', cf_handle: null, atcoder_handle: 'Other_AT' };
    expect((await reportSubmission(db, other, at('77'))).status).toBe('confirmed');
    expect(db.tables.judge_submissions.map((s) => [s.user_id, s.verified])).toEqual([['me', false], ['other', true]]);
  });

  it('cannot move a claim to another problem, nor pile claims up', async () => {
    stubJudges();
    const db = database();
    await reportSubmission(db, me, at('77'));
    expect((await reportSubmission(db, me, at('77', 'abc301/abc301_a'))).status).toBe('rejected');
    for (let i = 0; i < 49; i++) await reportSubmission(db, me, at(String(100 + i)));
    await expect(reportSubmission(db, me, at('999'))).rejects.toThrow(TOO_MANY_WAITING);
  });

  it('is confirmed by "Sync Progress" too', async () => {
    const judges = stubJudges();
    const db = database({ tasks: [task(1, 'AtCoder', 'abc042/arc058_a')] });
    await reportSubmission(db, me, at('77', 'abc042/arc058_a'));
    judges.at = [atRow(77, 'arc058/arc058_a', '2026-12-30T09:59:00Z')];
    const { completed, checks } = await verifyUserTasks(db, me);
    expect(completed).toHaveLength(1);
    expect(checks).toEqual([{ platform: 'AtCoder', pending: 1, status: 'ok' }]);
    expect(db.tables.judge_submissions).toMatchObject([{ verified: true, problem_id: 'abc042/arc058_a' }]);
  });
});
