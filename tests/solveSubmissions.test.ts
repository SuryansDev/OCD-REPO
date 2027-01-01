import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SubmissionResult } from '@/lib/submissions';

/** The hook runs once without a page: what matters here is what it does with the answer of the server. */
const { clearCache, success, extension } = vi.hoisted(() => ({
  clearCache: vi.fn(), success: vi.fn(), extension: { say: (_message: any) => {} },
}));
vi.mock('react', () => ({
  useState: (initial: any) => [initial, () => {}],
  useRef: (initial: any) => ({ current: initial }),
  useCallback: (run: any) => run,
  useEffect: (run: () => void) => run(),
}));
vi.mock('@/components/Toast', () => ({ toast: { success } }));
vi.mock('@/lib/dashboardCache', () => ({ clearDashboardCache: clearCache }));
vi.mock('@/lib/bridge/messages', () => ({ listenToExtension: (handle: any) => ((extension.say = handle), () => {}), sendToExtension: () => {} }));
import { useSubmissions } from '@/components/solve/useSubmissions';

const A = { platform: 'Codeforces', contestId: '1800', problem: 'A' } as const;
const OTHER = { platform: 'Codeforces', contestId: '4', problem: 'A' } as const;
const streak = { current_streak: 3, max_streak: 5 };
const submit = async (answer: Partial<SubmissionResult>, verdict = 'AC') => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'confirmed', verdict, completed: 0, streak: null, message: '', ...answer })));
  useSubmissions(A);
  extension.say({ type: 'submission', submission: { platform: 'Codeforces', problemId: '1800A', submissionId: '7', verdict } });
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(fetch).toHaveBeenCalledOnce();
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

it('forgets it once when a task was completed', async () => {
  await submit({ streak, completed: 1 });
  expect(clearCache).toHaveBeenCalledOnce();
  expect(success).toHaveBeenCalledOnce();
});

it('keeps it otherwise', async () => {
  await submit({});
  await submit({ status: 'rejected', streak });
  expect(clearCache).not.toHaveBeenCalled();
});

const OPENED = Date.parse('2027-01-01T12:30:00Z');
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

/** Opens the page and keeps what it shows. `answers` are those of the server by problem, or an HTTP status. `leave` closes the page. */
async function open({ answers = {}, problem = A, serverAhead = 0 }: {
  answers?: Record<string, Partial<SubmissionResult> | number>; problem?: Parameters<typeof useSubmissions>[0]; serverAhead?: number;
} = {}) {
  vi.restoreAllMocks();
  vi.useFakeTimers({ now: OPENED });
  const react: any = await import('react');
  let shown: any[] = [];
  const cleanups: (() => void)[] = [];
  const useState = react.useState;
  vi.spyOn(react, 'useState').mockImplementation((initial: any) =>
    Array.isArray(initial) ? [initial, (change: any) => { shown = change(shown); }] : useState(initial));
  vi.spyOn(react, 'useEffect').mockImplementation((run: any) => { cleanups.push(run()); });
  const asked: any[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: any) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    const answer = answers[body.problem_id] ?? {};
    const headers = { date: new Date(Date.now() + serverAhead).toUTCString() };
    return typeof answer === 'number'
      ? Response.json({ error: 'No' }, { status: answer, headers })
      : Response.json({ status: 'confirmed', verdict: 'AC', completed: 0, streak: null, message: '', ...answer }, { headers });
  }));
  useSubmissions(problem);
  const say = async (verdict: string, submissionId = '7', problemId = '1800A') => {
    extension.say({ type: 'submission', submission: { platform: 'Codeforces', problemId, submissionId, verdict, label: verdict, url: 'https://codeforces.com/x' } });
    await wait();
  };
  return { say, asked, answers, leave: () => cleanups.forEach((stop) => stop?.()), list: () => shown.map((s) => `${s.problemId} ${s.verdict} ${s.report}`), all: () => shown };
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('follows only the problem of this page, and drops a submission to another one', async () => {
  const page = await open({ answers: { '1800A': { status: 'rejected', message: 'That submission is for another problem.' } } });
  await page.say('AC', '8', '4A');
  expect(page.list()).toEqual([]);
  await page.say('AC');
  expect(page.list()).toEqual(['1800A AC older']);
});

it('does not take an old solve for what was just sent, and celebrates nothing', async () => {
  const page = await open({ answers: { '1800A': { submitted_at: '2026-12-20T12:00:00Z', completed: 1, streak } } });
  await page.say('pending');
  await page.say('AC');
  expect(page.list()).toEqual(['1800A AC older']);
  expect(success).not.toHaveBeenCalled();
  // The task is finished all the same
  expect(page.all()[0].message).toBe('The extension found an older submission, and that one completed your assignment. See on Codeforces what the new one got.');
  expect(clearCache).toHaveBeenCalledOnce();
});

it('knows an older one by the time of the server, whatever the clock of the computer says', async () => {
  const hour = 3_600_000;
  for (const serverAhead of [-5 * hour, 5 * hour]) {
    const at = (ms: number) => ({ submitted_at: new Date(OPENED + serverAhead + ms).toISOString() });
    for (const [ms, report] of [[60_000, 'confirmed'], [-120_000, 'older']] as const) {
      const page = await open({ serverAhead, answers: { '1800A': at(ms) } });
      await wait(61_000);
      await page.say('AC');
      expect(page.list()).toEqual([`1800A AC ${report}`]);
    }
  }
});

it('says so when the extension names the same submission for the next one', async () => {
  const page = await open({ answers: { '1800A': { verdict: 'WA', submitted_at: '2027-01-01T12:30:10Z' } } });
  await page.say('pending');
  await page.say('WA');
  expect(page.list()).toEqual(['1800A WA none']);
  await page.say('pending');
  await page.say('WA');
  expect(page.list()).toEqual(['1800A pending older', '1800A WA none']);
  expect(new Set(page.all().map((s) => s.submissionId)).size).toBe(2);
  expect(page.asked).toHaveLength(0);
});

it('keeps what the server found when the extension says something else later', async () => {
  const page = await open({ answers: { '1800A': { verdict: 'WA' } } });
  await page.say('AC');
  expect(page.list()).toEqual(['1800A WA confirmed']);
  await page.say('AC');
  expect(page.list()).toEqual(['1800A WA confirmed']);
});

it('asks again with the verdict that came in the meantime', async () => {
  const page = await open({ answers: { '1800A': { status: 'waiting' } } });
  await page.say('pending');
  await wait(5 * 60_000);
  await page.say('AC');
  await wait(20_000);
  expect(page.asked.map(({ verdict }) => verdict)).toEqual(['PENDING', 'AC']);
});

it('asks again when the login had run out, and not when the account is turned away', async () => {
  const refused = await open({ problem: OTHER, answers: { '4A': 403 } });
  await refused.say('AC', '8', '4A');
  expect(refused.list()).toEqual(['4A AC rejected']);
  const page = await open({ answers: { '1800A': 401 } });
  await page.say('AC');
  expect(page.list()).toEqual(['1800A AC waiting']);
  page.answers['1800A'] = {};
  await wait(20_000);
  expect(page.list()).toEqual(['1800A AC confirmed']);
});

it('stops when the page is left, but does not leave an old dashboard behind', async () => {
  const page = await open({ answers: { '1800A': { status: 'waiting' } } });
  const answer = page.say('AC');
  page.leave();
  await answer;
  await wait(600_000);
  expect(page.asked).toHaveLength(1);

  const other = await open({ answers: { '1800A': { completed: 1, streak } } });
  const done = other.say('AC');
  other.leave();
  await done;
  expect(success).not.toHaveBeenCalled();
  expect(clearCache).toHaveBeenCalledOnce();
});
