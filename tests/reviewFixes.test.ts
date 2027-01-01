import { afterEach, describe, expect, it, vi } from 'vitest';
import { readNextPath } from '@/lib/nextPath';
import { getProfileTaskLink } from '@/lib/profileAnalytics';
import { getTaskLink } from '@/lib/taskParser';
import { verifyUserTasks } from '@/lib/verification';
import { createFakeSupabase } from './fakeSupabase';
import { cfRow, stubJudges } from './judges';

vi.mock('@/lib/platformFetch', async (original) => ({
  ...(await original<typeof import('@/lib/platformFetch')>()),
  scheduleCFCall: (run: any) => run(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the page to go back to after signing in', () => {
  it('keeps pages of this site', () => {
    for (const path of ['/solve/codeforces/1800/A', '/profile?id=1', '/contests']) expect(readNextPath(path)).toBe(path);
  });
  it.each([null, '', '//evil.com', '/\\evil.com', 'https://evil.com', '/solve\\x', '/login', '/solvent', '/admin', '/solve/\nx', `/solve/${'a'.repeat(400)}`])('ignores %j', (raw) =>
    expect(readNextPath(raw)).toBeNull()
  );
});

describe('links to Codeforces', () => {
  it.each([getTaskLink, getProfileTaskLink])('lead gyms to the gym', (link) => {
    const to = (problem_slug_or_id: string) => link({ platform: 'Codeforces', problem_slug_or_id });
    expect(to('104000B')).toBe('https://codeforces.com/gym/104000/problem/B');
    expect(to('1800A::year:1')).toBe('https://codeforces.com/problemset/problem/1800/A');
    expect(to('1800/C1')).toBe('https://codeforces.com/problemset/problem/1800/C1');
  });
});

it('a database error about AtCoder does not cost anybody their Codeforces solves', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  stubJudges({ cf: [cfRow(12, '1800A', '2026-12-30T09:58:00Z')] });
  const db = createFakeSupabase({
    judge_submissions: [],
    tasks: [{ id: 1, platform: 'Codeforces', problem_slug_or_id: '1800A', assigned_to: 'me', status: 'Pending', assigned_date: '2026-12-30', created_at: '2026-12-30T00:05:00Z' }],
  });
  db.failNext('judge_submissions.select');
  const { completed } = await verifyUserTasks(db, { id: 'me', cf_handle: 'me_cf', lc_handle: null });
  expect(completed).toHaveLength(1);
});
