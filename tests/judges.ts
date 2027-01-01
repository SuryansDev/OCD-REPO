import { vi } from 'vitest';

/** Stand-ins for the public data of Codeforces and AtCoder Problems. No test talks to the real ones. */
export const seconds = (iso: string) => Date.parse(iso) / 1000;

/** Without a handle it is in everybody's list. */
export const cfRow = (id: number, problem: string, time: string, verdict: string | undefined = 'OK', name = problem, handle?: string) => {
  const [, contestId, index] = problem.match(/^(\d+)(\w+)$/)!;
  return { id, creationTimeSeconds: seconds(time), verdict, problem: { contestId: Number(contestId), index, name }, ...(handle ? { handle } : {}) };
};

export const atRow = (id: number, problem: string, time: string, result = 'AC', user_id = 'me_at') => {
  const [contest_id, problem_id] = problem.split('/');
  return { id, epoch_second: seconds(time), problem_id, contest_id, user_id, result };
};

export function stubJudges(initial: { cf?: any[]; at?: any[] } = {}) {
  const judges = { cf: initial.cf || [], at: initial.at || [], cfDown: false, cfLimited: false, atDown: false, calls: { cf: 0, at: 0 } };
  const reply = (body: any, status = 200) => new Response(JSON.stringify(body), { status });

  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.hostname === 'codeforces.com') {
      judges.calls.cf++;
      if (judges.cfDown) return new Response('<html>', { status: 502 });
      if (judges.cfLimited) return reply({ status: 'FAILED', comment: 'Call limit exceeded' }, 503);
      const from = Number(url.searchParams.get('from')) - 1;
      const user = url.searchParams.get('handle')!.toLowerCase();
      const newestFirst = judges.cf.filter((r) => !r.handle || r.handle.toLowerCase() === user).sort((a, b) => b.id - a.id);
      return reply({ status: 'OK', result: newestFirst.slice(from, from + Number(url.searchParams.get('count'))) });
    }
    if (url.hostname === 'kenkoooo.com') {
      judges.calls.at++;
      if (judges.atDown) return new Response('', { status: 503 });
      const since = Number(url.searchParams.get('from_second'));
      const user = url.searchParams.get('user')!.toLowerCase();
      const rows = judges.at.filter((r) => r.epoch_second >= since && r.user_id.toLowerCase() === user);
      return reply(rows.sort((a, b) => a.epoch_second - b.epoch_second).slice(0, 500));
    }
    throw new Error(`Unexpected request: ${input}`);
  }));
  return judges;
}

/** Waiting costs no time in tests. */
export function skipWaiting() {
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) => {
    queueMicrotask(run);
    return 0;
  }) as any);
}

export const UNIQUE = {
  judge_submissions: [{ name: 'unique_submission_per_user', columns: ['user_id', 'platform', 'submission_id'] }],
  round_handles: [{ name: 'idx_round_handles_handle', columns: ['round_id', 'platform', 'handle'] }],
  round_participants: [
    { name: 'round_participants_pkey', columns: ['round_id', 'user_id'] },
    { name: 'idx_round_participants_cf_handle', columns: ['round_id', 'cf_handle'] },
    { name: 'idx_round_participants_atcoder_handle', columns: ['round_id', 'atcoder_handle'] },
  ],
};
