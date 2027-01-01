import { cleanCodeforcesHandle, cleanLeetCodeHandle } from './handles';
import { atCoderTask, type JudgeSubmission } from './judge';
import { fetchAtCoderSubmissions, fetchCodeforcesPage, type JudgeLimits, type SolveStatus } from './judgeFeed';
import { DEFAULT_HEADERS, fetchWithTimeout } from './platformFetch';

export type { SolveStatus };

/**
 * Accepted submissions of one student on one platform, with the time of each
 * (Unix seconds). A problem can be accepted more than once.
 */
export interface SolveIndex {
  byId: Map<string, number[]>;
  /** Codeforces only: the same problem has two ids when a round runs in Div. 1 and Div. 2. */
  byName: Map<string, Array<{ contestId: number; at: number }>>;
}

export interface SolveResult {
  status: SolveStatus;
  solves: SolveIndex;
}

export function createSolveIndex(): SolveIndex {
  return { byId: new Map(), byName: new Map() };
}

/** "1800/a" and "1800A" are the same problem. */
export function normalizeCodeforcesId(problemId: string): string {
  return problemId.replace(/[\s/]/g, '').toUpperCase();
}

export function normalizeLeetCodeSlug(slug: string): string {
  return slug
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\/leetcode\.com\/problems\//, '')
    .replace(/\/.*$/, '');
}

export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9+]/g, '');
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function addCodeforcesSubmission(index: SolveIndex, sub: any) {
  const { contestId, index: letter, name } = sub?.problem || {};
  const at = sub?.creationTimeSeconds;
  if (sub?.verdict !== 'OK' || !contestId || !letter || !at) return;
  push(index.byId, normalizeCodeforcesId(`${contestId}${letter}`), at);
  if (name) push(index.byName, normalizeTitle(name), { contestId, at });
}

export function leetCodeSolveIndex(submissions: any): SolveIndex | undefined {
  if (!Array.isArray(submissions)) return undefined;
  const index = createSolveIndex();
  for (const sub of submissions) {
    const at = Number(sub?.timestamp);
    if (sub?.titleSlug && at) push(index.byId, normalizeLeetCodeSlug(sub.titleSlug), at);
  }
  return index;
}

/**
 * LeetCode's answer about somebody who does not exist or hides their profile. It reports its own
 * trouble in the same way, with no user and a list of errors: that says nothing about the student.
 */
export function isUnknownLeetCodeUser(answer: any): boolean {
  if (!answer?.data || answer.data.matchedUser) return false;
  const errors = Array.isArray(answer.errors) ? answer.errors : [];
  return errors.length === 0 || errors.some((e: any) => /not exist|not found|private/i.test(String(e?.message || '')));
}

const CF_PAGE_SIZE = 1000;
const CF_MAX_PAGES = 10;

/**
 * Reads submissions newest first and stops as soon as every wanted problem has
 * been seen, so a student who syncs late is still credited.
 */
export async function fetchCodeforcesSolves(rawHandle: string, wantedIds: string[], limits: JudgeLimits = {}): Promise<SolveResult> {
  const handle = cleanCodeforcesHandle(rawHandle);
  const solves = createSolveIndex();
  if (!handle) return { status: 'not_found', solves };
  const wanted = wantedIds.map(normalizeCodeforcesId);

  for (let page = 0; page < CF_MAX_PAGES; page++) {
    const { status, rows } = await fetchCodeforcesPage(handle, page * CF_PAGE_SIZE + 1, CF_PAGE_SIZE, limits);
    // Keep whatever earlier pages found, but report that the check is incomplete.
    if (status !== 'ok') return { status, solves };

    rows.forEach((sub) => addCodeforcesSubmission(solves, sub));
    if (rows.length < CF_PAGE_SIZE || wanted.every((id) => solves.byId.has(id))) break;
  }

  return { status: 'ok', solves };
}

export function judgeSolveIndex(submissions: JudgeSubmission[]): SolveIndex {
  const index = createSolveIndex();
  for (const { platform, problemId, verdict, name, at } of submissions) {
    if (verdict !== 'AC') continue;
    if (platform === 'AtCoder') {
      push(index.byId, atCoderTask(problemId), at);
    } else {
      push(index.byId, normalizeCodeforcesId(problemId), at);
      if (name) push(index.byName, normalizeTitle(name), { contestId: parseInt(problemId, 10), at });
    }
  }
  return index;
}

/**
 * Reads what was submitted since `since` (Unix seconds), usually the day the oldest
 * open task was assigned. Only if a task was not solved in that time, the submissions
 * before it are read too: it may have been solved before it was assigned.
 */
export async function fetchAtCoderSolves(
  rawHandle: string,
  wantedIds: string[],
  since: number,
  { deadline }: JudgeLimits = {}
): Promise<SolveResult & { submissions: JudgeSubmission[] }> {
  const recent = await fetchAtCoderSubmissions(rawHandle, since, { deadline });
  const solves = judgeSolveIndex(recent.submissions);
  const result = { status: recent.status, submissions: recent.submissions, solves };
  if (recent.status !== 'ok' || wantedIds.every((id) => solves.byId.has(atCoderTask(id)))) return result;

  const older = await fetchAtCoderSubmissions(rawHandle, 0, { until: since, deadline });
  return { ...result, status: older.status, solves: judgeSolveIndex([...older.submissions, ...recent.submissions]) };
}

/**
 * LeetCode only ever reveals the latest 20 accepted submissions, whatever limit
 * is asked for. That is why tasks are also verified when the dashboard opens
 * and during the daily sync, not just when the student presses the button.
 */
export async function fetchLeetCodeSolves(rawHandle: string, { deadline = Infinity }: JudgeLimits = {}): Promise<SolveResult> {
  const username = cleanLeetCodeHandle(rawHandle);
  const empty = createSolveIndex();
  if (!username) return { status: 'not_found', solves: empty };

  try {
    const res = await fetchWithTimeout(
      'https://leetcode.com/graphql',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...DEFAULT_HEADERS, Referer: 'https://leetcode.com' },
        body: JSON.stringify({
          query: `
            query recentSolves($username: String!) {
              matchedUser(username: $username) { username }
              recentAcSubmissionList(username: $username, limit: 20) { titleSlug timestamp }
            }
          `,
          variables: { username },
        }),
        cache: 'no-store',
      },
      Math.min(8000, deadline - Date.now())
    );
    const data = res.ok ? await res.json().catch(() => null) : null;
    if (!data?.data || (!data.data.matchedUser && !isUnknownLeetCodeUser(data))) return { status: 'unavailable', solves: empty };

    const solves = data.data.matchedUser ? leetCodeSolveIndex(data.data.recentAcSubmissionList) : undefined;
    return solves ? { status: 'ok', solves } : { status: 'not_found', solves: empty };
  } catch {
    return { status: 'unavailable', solves: empty };
  }
}
