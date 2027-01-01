import { cleanAtCoderHandle, cleanCodeforcesHandle } from './handles';
import type { JudgeSubmission } from './judge';
import { DEFAULT_HEADERS, fetchWithTimeout, noteCFRateLimit, scheduleAtCoderCall, scheduleCFCall } from './platformFetch';

/**
 * The public submission lists of the judges.
 *
 * ok           the platform answered
 * unavailable  it is down, slow or rate limiting us: say so, never "keep solving"
 * not_found    the handle does not exist or its submissions are private
 */
export type SolveStatus = 'ok' | 'unavailable' | 'not_found';

export interface SubmissionFeed {
  status: SolveStatus;
  /** Also filled when the status is not ok: whatever was read before that. */
  submissions: JudgeSubmission[];
}

/** For a caller that cannot wait as long as usual. Nothing is asked after the deadline (milliseconds, as Date.now()). */
export interface JudgeLimits {
  attempts?: number;
  deadline?: number;
}

/** The time a request has left, asked when it is its turn: waiting in the queue can take longer than the deadline. */
function timeLeft(timeoutMs: number, deadline: number): number {
  const left = Math.min(timeoutMs, deadline - Date.now());
  if (left <= 0) throw new Error('The deadline is over');
  return left;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ─── Codeforces ─────────────────────────────────────────────
/** One page of user.status, newest first. */
export async function fetchCodeforcesPage(
  handle: string,
  from: number,
  count: number,
  { attempts = 3, timeoutMs = 10_000, deadline = Infinity }: JudgeLimits & { timeoutMs?: number } = {}
): Promise<{ status: SolveStatus; rows: any[] }> {
  const url = `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=${from}&count=${count}`;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await pause(500 * attempt);
    if (Date.now() >= deadline) break;
    try {
      const res = await scheduleCFCall(() =>
        fetchWithTimeout(url, { headers: DEFAULT_HEADERS, cache: 'no-store' }, timeLeft(timeoutMs, deadline))
      );
      const data = await res.json().catch(() => null);
      const comment = String(data?.comment || '').toLowerCase();
      if (comment.includes('limit')) noteCFRateLimit();
      else if (comment.includes('not found')) return { status: 'not_found', rows: [] };
      else if (data?.status === 'OK' && Array.isArray(data.result)) return { status: 'ok', rows: data.result };
    } catch {
      // timeout or network error: try again
    }
  }
  return { status: 'unavailable', rows: [] };
}

const CODEFORCES_VERDICTS: Record<string, string> = {
  OK: 'AC',
  WRONG_ANSWER: 'WA',
  TIME_LIMIT_EXCEEDED: 'TLE',
  MEMORY_LIMIT_EXCEEDED: 'MLE',
  IDLENESS_LIMIT_EXCEEDED: 'ILE',
  RUNTIME_ERROR: 'RE',
  COMPILATION_ERROR: 'CE',
  PRESENTATION_ERROR: 'PE',
  CHALLENGED: 'HACKED',
  TESTING: 'pending',
  SUBMITTED: 'pending',
};

export function toCodeforcesSubmission(row: any): JudgeSubmission | null {
  const { contestId, index, name } = row?.problem || {};
  if (!row?.id || !contestId || !index || !row.creationTimeSeconds) return null;
  return {
    platform: 'Codeforces',
    problemId: `${contestId}${index}`.toUpperCase(),
    submissionId: String(row.id),
    // Codeforces leaves the verdict out while a submission waits in the queue
    verdict: row.verdict ? CODEFORCES_VERDICTS[row.verdict] || row.verdict : 'pending',
    at: row.creationTimeSeconds,
    name,
  };
}

const CF_MAX_PAGES = 4;

/** Reads newest first, a small page and then large ones, until `enough` says so about the oldest one read. */
export async function fetchCodeforcesSubmissions(
  rawHandle: string,
  enough: (oldest: JudgeSubmission) => boolean,
  options: { firstPage?: number; attempts?: number; timeoutMs?: number } = {}
): Promise<SubmissionFeed> {
  const handle = cleanCodeforcesHandle(rawHandle);
  const submissions: JudgeSubmission[] = [];
  if (!handle) return { status: 'not_found', submissions };

  let from = 1;
  for (let page = 0; page < CF_MAX_PAGES; page++) {
    const count = page === 0 ? options.firstPage ?? 50 : 1000;
    const { status, rows } = await fetchCodeforcesPage(handle, from, count, options);
    if (status !== 'ok') return { status, submissions };
    rows.forEach((row) => {
      const sub = toCodeforcesSubmission(row);
      if (sub) submissions.push(sub);
    });
    const oldest = submissions[submissions.length - 1];
    if (rows.length < count || (oldest && enough(oldest))) return { status: 'ok', submissions };
    from += count;
  }
  // There is more than was read, so nobody may take a submission that is not here for missing
  return { status: 'unavailable', submissions };
}

// ─── AtCoder ────────────────────────────────────────────────
// AtCoder itself shows submissions only to people who are signed in. AtCoder
// Problems collects them all and publishes them, usually within a few minutes.
const ATCODER_API = 'https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions';
const ATCODER_PAGE_SIZE = 500;
const ATCODER_MAX_PAGES = 6;

export function toAtCoderSubmission(row: any): JudgeSubmission | null {
  if (!row?.id || !row.problem_id || !row.contest_id || !row.epoch_second) return null;
  const result = String(row.result || '');
  return {
    platform: 'AtCoder',
    problemId: `${row.contest_id}/${row.problem_id}`.toLowerCase(),
    submissionId: String(row.id),
    // "WJ", "WR" and "12/40" are states of a submission that is still being judged
    verdict: /^[A-Z]+$/.test(result) && !['WJ', 'WR'].includes(result) ? result : 'pending',
    at: row.epoch_second,
  };
}

/** Reads oldest first from `fromSecond` on. An unknown handle looks the same as one without submissions. */
export async function fetchAtCoderSubmissions(
  rawHandle: string,
  fromSecond: number,
  { until = Infinity, timeoutMs = 10_000, deadline = Infinity } = {}
): Promise<SubmissionFeed> {
  const handle = cleanAtCoderHandle(rawHandle);
  const byId = new Map<string, JudgeSubmission>();
  const feed = (status: SolveStatus): SubmissionFeed => ({ status, submissions: Array.from(byId.values()) });
  if (!handle) return feed('not_found');

  let from = Math.max(0, Math.floor(fromSecond));
  for (let page = 0; page < ATCODER_MAX_PAGES; page++) {
    if (Date.now() >= deadline) return feed('unavailable');
    let rows: any;
    try {
      const res = await scheduleAtCoderCall(() =>
        fetchWithTimeout(
          `${ATCODER_API}?user=${encodeURIComponent(handle)}&from_second=${from}`,
          { headers: DEFAULT_HEADERS, cache: 'no-store' },
          timeLeft(timeoutMs, deadline)
        )
      );
      rows = res.ok ? await res.json() : null;
    } catch {
      rows = null;
    }
    if (!Array.isArray(rows)) return feed('unavailable');

    rows.forEach((row) => {
      const sub = toAtCoderSubmission(row);
      if (sub && String(row.user_id).toLowerCase() === handle.toLowerCase()) byId.set(sub.submissionId, sub);
    });
    const last = Number(rows[rows.length - 1]?.epoch_second);
    if (rows.length < ATCODER_PAGE_SIZE || !(last < until) || last <= from) return feed('ok');
    // The same second again: the page may have ended in the middle of it
    from = last;
  }
  // As above: there is more
  return feed('unavailable');
}
