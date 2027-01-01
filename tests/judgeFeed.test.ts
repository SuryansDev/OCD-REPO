import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchAtCoderSubmissions, fetchCodeforcesPage, fetchCodeforcesSubmissions } from '@/lib/judgeFeed';
import { getUnconfirmed, settleUnconfirmed } from '@/lib/judgeSubmissions';
import { createFakeSupabase } from './fakeSupabase';
import { atRow, cfRow, skipWaiting, stubJudges } from './judges';

/** How long a request waits for its turn. */
let queue = 0;
const wait = async (run: any) => {
  vi.setSystemTime(Date.now() + queue);
  return run();
};
vi.mock('@/lib/platformFetch', async (original) => ({
  ...(await original<typeof import('@/lib/platformFetch')>()),
  scheduleCFCall: (run: any) => wait(run),
  scheduleAtCoderCall: (run: any) => wait(run),
}));

const NOW = '2026-12-30T10:00:00.000Z';
const at = (second: number) => new Date(Date.parse('2026-12-01T00:00:00Z') + second * 1000).toISOString();

beforeEach(() => {
  queue = 0;
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  skipWaiting();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('asks no judge when the deadline passed while the request waited for its turn', async () => {
  const judges = stubJudges({ cf: [cfRow(1, '1800A', NOW)] });
  queue = 3000;
  expect((await fetchCodeforcesPage('me_cf', 1, 10, { attempts: 1, deadline: Date.now() + 2000 })).status).toBe('unavailable');
  expect((await fetchAtCoderSubmissions('me_at', 0, { deadline: Date.now() + 2000 })).status).toBe('unavailable');
  expect(judges.calls).toEqual({ cf: 0, at: 0 });
  expect((await fetchCodeforcesPage('me_cf', 1, 10, { attempts: 1, deadline: Date.now() + 4000 })).status).toBe('ok');
});

it('does not call a list complete that goes on', async () => {
  stubJudges({
    cf: Array.from({ length: 3100 }, (_, i) => cfRow(i + 1, '1800A', at(i))),
    at: Array.from({ length: 3100 }, (_, i) => atRow(i + 1, 'abc300/abc300_a', at(i), 'WA')),
  });
  const cf = await fetchCodeforcesSubmissions('me_cf', (oldest) => Number(oldest.submissionId) <= 10);
  expect([cf.status, cf.submissions.length]).toEqual(['unavailable', 3050]);
  expect((await fetchCodeforcesSubmissions('me_cf', (oldest) => Number(oldest.submissionId) <= 100)).status).toBe('ok');
  expect((await fetchAtCoderSubmissions('me_at', 0)).status).toBe('unavailable');
  expect((await fetchAtCoderSubmissions('me_at', Date.parse(at(200)) / 1000)).status).toBe('ok');
});

it('keeps a claim that the part which was read does not have', async () => {
  const claim = { id: 1, user_id: 'me', platform: 'AtCoder', problem_id: 'abc300/abc300_a', submission_id: '3090', handle: 'me_at', verdict: 'AC', submitted_at: at(0), verified: false, created_at: at(0) };
  const db = createFakeSupabase({ judge_submissions: [claim] });
  stubJudges({ at: Array.from({ length: 3100 }, (_, i) => atRow(i + 1, 'abc300/abc300_a', at(i))) });
  const outcome = await settleUnconfirmed(db, await getUnconfirmed(db, 'me'), await fetchAtCoderSubmissions('me_at', 0));
  expect(outcome.get('3090')).toBe('waiting');
  expect(db.tables.judge_submissions).toHaveLength(1);
});
