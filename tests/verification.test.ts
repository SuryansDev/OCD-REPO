import { afterEach, describe, expect, it, vi } from 'vitest';
import { addCodeforcesSubmission, createSolveIndex, fetchCodeforcesSolves, fetchLeetCodeSolves, leetCodeSolveIndex } from '@/lib/solves';
import { completeSolvedTasks, describeVerification, findSolveTimes, getCompletionTime, matchSolvedTasks } from '@/lib/verification';
import { createFakeSupabase } from './fakeSupabase';

const at = (iso: string) => Date.parse(iso) / 1000;
const ac = (contestId: number, index: string, time: string, name = 'X', verdict = 'OK') => ({
  verdict,
  creationTimeSeconds: at(time),
  problem: { contestId, index, name },
});
const task = (over = {}) => ({
  id: 1,
  platform: 'Codeforces' as const,
  problem_slug_or_id: '1903A',
  assigned_date: '2026-12-21',
  created_at: '2026-12-21T00:05:00+05:30',
  ...over,
});
const cf = (...subs: any[]) => {
  const index = createSolveIndex();
  subs.forEach((s) => addCodeforcesSubmission(index, s));
  return index;
};

describe('completion time', () => {
  it('is when the problem was solved, not when it was synced', () => {
    const solves = cf(ac(1903, 'A', '2026-12-21T22:00:00+05:30'));
    expect(matchSolvedTasks([task()], { Codeforces: solves })[0].completed_at).toBe('2026-12-21T16:30:00.000Z');
  });

  it('is the first accepted answer since the task was assigned', () => {
    const times = ['2026-11-01', '2026-12-23', '2026-12-22'].map((d) => at(`${d}T12:00:00+05:30`));
    expect(getCompletionTime(task(), times)).toBe(new Date('2026-12-22T12:00:00+05:30').toISOString());
  });

  it('counts a solve on the assigned day even if it came before the rollout', () => {
    const early = at('2026-12-21T00:01:00+05:30');
    expect(getCompletionTime(task(), [early])).toBe(new Date(early * 1000).toISOString());
  });

  it('is the moment of assignment for a problem solved long before', () => {
    expect(getCompletionTime(task(), [at('2025-01-01T00:00:00Z')])).toBe(task().created_at);
  });

  it('is null for an unsolved problem', () => {
    expect(getCompletionTime(task(), [])).toBeNull();
  });
});

describe('matching', () => {
  it('ignores wrong answers', () => {
    const solves = cf(ac(1903, 'A', '2026-12-22T00:00:00Z', 'X', 'WRONG_ANSWER'));
    expect(matchSolvedTasks([task()], { Codeforces: solves })).toEqual([]);
  });

  it.each(['1903A', '1903/A', '1903a'])('accepts the id written as %s', (problem_slug_or_id) => {
    const solves = cf(ac(1903, 'A', '2026-12-22T00:00:00Z'));
    expect(findSolveTimes(task({ problem_slug_or_id }), solves)).toHaveLength(1);
  });

  it('accepts the Div. 2 copy of a sheet problem', () => {
    // CP-31 lists 1827A; a Div. 2 contestant solves the same problem as 1828C.
    const solves = cf(ac(1828, 'C', '2026-12-22T00:00:00Z', 'Counting Orders'));
    expect(findSolveTimes(task({ problem_slug_or_id: '1827A' }), solves)).toHaveLength(1);
  });

  it('does not accept an unrelated problem with the same name', () => {
    const solves = cf(ac(1061, 'A', '2026-12-22T00:00:00Z', 'Coins'));
    expect(findSolveTimes(task({ problem_slug_or_id: '1814A' }), solves)).toEqual([]);
  });

  it('keeps platforms apart', () => {
    const lc = leetCodeSolveIndex([{ titleSlug: 'two-sum', timestamp: '1797820895' }])!;
    const lcTask = task({ platform: 'LeetCode', problem_slug_or_id: 'two-sum' });
    expect(matchSolvedTasks([lcTask as any], { LeetCode: lc })).toHaveLength(1);
    expect(matchSolvedTasks([lcTask as any], { Codeforces: lc })).toEqual([]);
  });
});

describe('saving', () => {
  it('completes only this student’s pending tasks', async () => {
    const db = createFakeSupabase({
      tasks: [
        { ...task(), assigned_to: 'me', status: 'Pending' },
        { ...task({ id: 2 }), assigned_to: 'other', status: 'Pending' },
      ],
    });
    await completeSolvedTasks(db, 'me', { Codeforces: cf(ac(1903, 'A', '2026-12-22T00:00:00Z')) });
    expect(db.tables.tasks.map((t) => t.status)).toEqual(['Completed', 'Pending']);
  });

  it('finds tasks beyond the 1,000 row limit', async () => {
    const many = Array.from({ length: 1500 }, (_, i) => ({
      ...task({ id: i, problem_slug_or_id: i === 1400 ? '1903A' : '9999Z' }),
      assigned_to: 'me',
      status: 'Pending',
    }));
    const done = await completeSolvedTasks(createFakeSupabase({ tasks: many }), 'me', {
      Codeforces: cf(ac(1903, 'A', '2026-12-22T00:00:00Z')),
    });
    expect(done.map((t) => t.id)).toEqual([1400]);
  });
});

describe('asking the platforms', () => {
  afterEach(() => void vi.unstubAllGlobals());
  const reply = (body: any, status = 200) => new Response(JSON.stringify(body), { status });

  it('keeps reading Codeforces pages until the problem is found', async () => {
    const page = Array.from({ length: 1000 }, (_, i) => ac(100 + i, 'B', '2026-12-22T00:00:00Z'));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply({ status: 'OK', result: page }))
      .mockResolvedValueOnce(reply({ status: 'OK', result: [ac(1903, 'A', '2026-12-21T12:00:00Z')] }));
    vi.stubGlobal('fetch', fetchMock);
    const { status, solves } = await fetchCodeforcesSolves('someone', ['1903A']);
    expect(status).toBe('ok');
    expect(solves.byId.has('1903A')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tells "down" apart from "no such handle"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502</html>', { status: 502 })));
    expect((await fetchCodeforcesSolves('someone', ['1A'])).status).toBe('unavailable');
    expect((await fetchLeetCodeSolves('someone')).status).toBe('unavailable');

    vi.stubGlobal('fetch', vi.fn(async () => reply({ status: 'FAILED', comment: 'handles: User x not found' }, 400)));
    expect((await fetchCodeforcesSolves('x', ['1A'])).status).toBe('not_found');
    vi.stubGlobal('fetch', vi.fn(async () => reply({ data: { matchedUser: null, recentAcSubmissionList: null } })));
    expect((await fetchLeetCodeSolves('x')).status).toBe('not_found');
  });
});

describe('message', () => {
  const check = (status: any, platform: any = 'LeetCode') => ({ platform, pending: 1, status });

  it('blames the platform, not the student, when it is down', () => {
    const r = describeVerification(0, [check('unavailable'), check('ok', 'Codeforces')], false);
    expect(r.outcome).toBe('unavailable');
    expect(r.message).toContain("Couldn't reach LeetCode");
    expect(r.message).not.toContain('Keep solving');
  });

  it('still mentions an outage when something else was verified', () => {
    const r = describeVerification(1, [check('unavailable')], false);
    expect(r.outcome).toBe('verified');
    expect(r.message).toMatch(/Verified 1 task!.*Couldn't reach/);
  });

  it('says keep solving only when everything was really checked', () => {
    expect(describeVerification(0, [check('ok')], false).message).toContain('Keep solving');
    expect(describeVerification(0, [check('missing_handle')], false).message).toContain('Add your LeetCode handle');
  });
});
