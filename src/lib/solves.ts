import { cleanCodeforcesHandle, cleanLeetCodeHandle } from './handles';
import { DEFAULT_HEADERS, fetchWithTimeout, noteCFRateLimit, scheduleCFCall } from './platformFetch';

/**
 * Accepted submissions of one student on one platform, with the time of each
 * (Unix seconds). A problem can be accepted more than once.
 */
export interface SolveIndex {
  byId: Map<string, number[]>;
  /** Codeforces only: the same problem has two ids when a round runs in Div. 1 and Div. 2. */
  byName: Map<string, Array<{ contestId: number; at: number }>>;
}

/**
 * ok           the platform answered
 * unavailable  it is down, slow or rate limiting us: say so, never "keep solving"
 * not_found    the handle does not exist or its submissions are private
 */
export type SolveStatus = 'ok' | 'unavailable' | 'not_found';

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

const CF_PAGE_SIZE = 1000;
const CF_MAX_PAGES = 10;

/**
 * Reads submissions newest first and stops as soon as every wanted problem has
 * been seen, so a student who syncs late is still credited.
 */
export async function fetchCodeforcesSolves(rawHandle: string, wantedIds: string[]): Promise<SolveResult> {
  const handle = cleanCodeforcesHandle(rawHandle);
  const solves = createSolveIndex();
  if (!handle) return { status: 'not_found', solves };
  const wanted = wantedIds.map(normalizeCodeforcesId);

  for (let page = 0; page < CF_MAX_PAGES; page++) {
    const url =
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}` +
      `&from=${page * CF_PAGE_SIZE + 1}&count=${CF_PAGE_SIZE}`;

    let rows: any[] | null = null;
    for (let attempt = 0; attempt < 3 && !rows; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 500 * attempt));
      try {
        const res = await scheduleCFCall(() =>
          fetchWithTimeout(url, { headers: DEFAULT_HEADERS, cache: 'no-store' }, 10_000)
        );
        const data = await res.json().catch(() => null);
        const comment = String(data?.comment || '').toLowerCase();
        if (comment.includes('limit')) {
          noteCFRateLimit();
        } else if (comment.includes('not found')) {
          return { status: 'not_found', solves };
        } else if (data?.status === 'OK' && Array.isArray(data.result)) {
          rows = data.result;
        }
      } catch {
        // timeout or network error: try again
      }
    }

    // Keep whatever earlier pages found, but report that the check is incomplete.
    if (!rows) return { status: 'unavailable', solves };

    rows.forEach((sub) => addCodeforcesSubmission(solves, sub));
    if (rows.length < CF_PAGE_SIZE || wanted.every((id) => solves.byId.has(id))) break;
  }

  return { status: 'ok', solves };
}

/**
 * LeetCode only ever reveals the latest 20 accepted submissions, whatever limit
 * is asked for. That is why tasks are also verified when the dashboard opens
 * and during the daily sync, not just when the student presses the button.
 */
export async function fetchLeetCodeSolves(rawHandle: string): Promise<SolveResult> {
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
      8000
    );
    const data = res.ok ? await res.json().catch(() => null) : null;
    if (!data?.data) return { status: 'unavailable', solves: empty };

    const solves = data.data.matchedUser ? leetCodeSolveIndex(data.data.recentAcSubmissionList) : undefined;
    return solves ? { status: 'ok', solves } : { status: 'not_found', solves: empty };
  } catch {
    return { status: 'unavailable', solves: empty };
  }
}
