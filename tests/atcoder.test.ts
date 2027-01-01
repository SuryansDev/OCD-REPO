import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanAtCoderHandle, getAtCoderProfileUrl } from '@/lib/handles';
import { hasAtCoderField, judgeProblemFromPath, solvePath } from '@/lib/judge';
import { fetchAtCoderSolves } from '@/lib/solves';
import { formatProblemTitle, getTaskLink, parseTaskLink } from '@/lib/taskParser';
import { describeVerification, verifyUserTasks } from '@/lib/verification';
import { createFakeSupabase } from './fakeSupabase';
import { atRow, seconds, stubJudges } from './judges';

vi.mock('@/lib/platformFetch', async (original) => ({
  ...(await original<typeof import('@/lib/platformFetch')>()),
  scheduleCFCall: (run: any) => run(),
  scheduleAtCoderCall: (run: any) => run(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('links and handles', () => {
  it.each([
    ['https://atcoder.jp/contests/abc300/tasks/abc300_a', 'abc300/abc300_a'],
    ['atcoder.jp/contests/ABC300/tasks/ABC300_A?lang=en', 'abc300/abc300_a'],
    ['https://atcoder.jp/contests/abc042/tasks/arc058_a/editorial', 'abc042/arc058_a'],
    ['https://atcoder.jp/contests/typical90/tasks/typical90_a', 'typical90/typical90_a'],
  ])('reads %s', (link, problemSlugOrId) => expect(parseTaskLink(link)).toEqual({ platform: 'AtCoder', problemSlugOrId }));

  it.each(['https://atcoder.jp/contests/abc300', 'https://atcoder.jp.evil.com/contests/abc300/tasks/abc300_a', 'https://notatcoder.jp/contests/a/tasks/b'])(
    'ignores %s',
    (link) => expect(parseTaskLink(link)).toBeNull()
  );

  it('links back and shows a short title', () => {
    expect(getTaskLink({ platform: 'AtCoder', problem_slug_or_id: 'abc042/arc058_a::year:1' })).toBe('https://atcoder.jp/contests/abc042/tasks/arc058_a');
    expect(formatProblemTitle('abc300/abc300_a', 'AtCoder')).toBe('ABC300 A');
    expect(formatProblemTitle('abc042/arc058_a', 'AtCoder')).toBe('ABC042 (arc058_a)');
  });

  it('cleans handles', () => {
    expect(['https://atcoder.jp/users/tourist?lang=en', '@tourist', ' tourist/ ', '--', null].map(cleanAtCoderHandle)).toEqual(['tourist', 'tourist', 'tourist', '', '']);
    expect(getAtCoderProfileUrl('n/a')).toBeNull();
    expect(getAtCoderProfileUrl('tourist')).toBe('https://atcoder.jp/users/tourist');
  });
});

describe('solves', () => {
  it('reads every page, and older submissions only when a task was not found', async () => {
    const start = seconds('2026-12-20T00:00:00Z');
    const many = Array.from({ length: 700 }, (_, i) => atRow(1000 + i, 'abc300/abc300_a', new Date((start + i) * 1000).toISOString(), 'WA'));
    const judges = stubJudges({ at: [atRow(1, 'abc100/abc100_a', '2026-01-01T00:00:00Z'), ...many, atRow(5000, 'abc300/abc300_a', '2026-12-21T00:00:00Z')] });

    const found = await fetchAtCoderSolves('ME_AT', ['abc300/abc300_a'], start);
    expect(found.solves.byId.get('abc300_a')).toEqual([seconds('2026-12-21T00:00:00Z')]);
    expect(judges.calls.at).toBe(2);
    expect((await fetchAtCoderSolves('me_at', ['x/abc100_a'], start)).solves.byId.has('abc100_a')).toBe(true);
  });

  const setup = (user = {}) =>
    createFakeSupabase({
      users: [{ id: 'me', ...user }], judge_submissions: [],
      tasks: [{ id: 1, platform: 'AtCoder', problem_slug_or_id: 'abc300/abc300_a', assigned_to: 'me', status: 'Pending', assigned_date: '2026-12-30', created_at: '2026-12-30T00:05:00Z' }],
    });
  const user = { id: 'me', cf_handle: null, lc_handle: null };

  it('finds the handle by itself when the caller did not load it', async () => {
    stubJudges({ at: [atRow(1, 'abc300/abc300_a', '2026-12-30T08:00:00Z')] });
    expect((await verifyUserTasks(setup({ atcoder_handle: 'me_at' }), user)).completed).toHaveLength(1);
    expect((await verifyUserTasks(setup(), user)).checks).toEqual([{ platform: 'AtCoder', pending: 1, status: 'missing_handle' }]);
  });

  it('says that AtCoder can be late', async () => {
    const judges = stubJudges();
    const { checks } = await verifyUserTasks(setup(), { ...user, atcoder_handle: 'me_at' });
    expect(describeVerification(0, checks, false).message).toMatch(/Keep solving! AtCoder results can take a few minutes/);
    judges.atDown = true;
    const down = await verifyUserTasks(setup(), { ...user, atcoder_handle: 'me_at' });
    expect(describeVerification(0, down.checks, false)).toMatchObject({ outcome: 'unavailable' });
  });
});

describe('while AtCoder is not offered', () => {
  beforeEach(() => void vi.stubEnv('NEXT_PUBLIC_ATCODER', ''));
  afterEach(() => void vi.unstubAllEnvs());

  it('refuses its links and pages, and shows no handle', () => {
    expect(parseTaskLink('https://atcoder.jp/contests/abc300/tasks/abc300_a')).toBeNull();
    expect(solvePath('AtCoder', 'abc300/abc300_a')).toBeNull();
    expect(judgeProblemFromPath('atcoder', 'abc300', 'abc300_a')).toBeNull();
    expect(hasAtCoderField({ atcoder_handle: 'tourist' })).toBe(false);
    expect(getAtCoderProfileUrl('tourist')).toBeNull();
  });

  it('leaves Codeforces as it is', () => {
    expect(parseTaskLink('https://codeforces.com/contest/1800/problem/A')?.problemSlugOrId).toBe('1800A');
    expect(solvePath('Codeforces', '1800A')).toBe('/solve/codeforces/1800/A');
  });
});
