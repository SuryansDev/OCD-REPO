/**
 * Problems that can be solved on the site: how they are named and where they live.
 *
 * Codeforces ids are "1800A". AtCoder ids are "abc300/abc300_a", contest then task,
 * because a task can belong to a contest with another name (abc042/arc058_a).
 */
export type JudgePlatform = 'Codeforces' | 'AtCoder';

/**
 * AtCoder is built and tested but not offered: its links are not accepted, and nothing
 * on the site mentions it apart from the contest calendar. NEXT_PUBLIC_ATCODER=on brings it back.
 */
export const isAtCoderOn = () => process.env.NEXT_PUBLIC_ATCODER === 'on';

/** Whether a profile shows an AtCoder handle. The field is missing until the database has a place for it. */
export const hasAtCoderField = (profile: object) => isAtCoderOn() && 'atcoder_handle' in profile;

export interface JudgeProblem {
  platform: JudgePlatform;
  /** "1800" or "abc300" */
  contestId: string;
  /** "A" or "abc300_a" */
  problem: string;
}

const CODEFORCES_ID = /^(\d+)\/?([A-Za-z]\d*)$/;
const ATCODER_ID = /^([a-z0-9_-]+)\/([a-z0-9_-]+)$/i;

export function isJudgePlatform(platform: string): platform is JudgePlatform {
  return platform === 'Codeforces' || (platform === 'AtCoder' && isAtCoderOn());
}

/** Reads the id a task is stored under. Null when it is not a problem of that judge. */
export function parseJudgeProblem(platform: string, id: string | null | undefined): JudgeProblem | null {
  const clean = (id || '').replace(/::year:.*$/, '').trim();
  if (platform === 'Codeforces') {
    const m = clean.match(CODEFORCES_ID);
    return m && { platform, contestId: m[1], problem: m[2].toUpperCase() };
  }
  if (platform === 'AtCoder') {
    const m = clean.match(ATCODER_ID);
    return m && { platform, contestId: m[1].toLowerCase(), problem: m[2].toLowerCase() };
  }
  return null;
}

/** The id to store: "1800A" or "abc300/abc300_a". */
export function judgeProblemId({ platform, contestId, problem }: JudgeProblem): string {
  return platform === 'Codeforces' ? `${contestId}${problem.toUpperCase()}` : `${contestId}/${problem}`.toLowerCase();
}

export function judgeProblemUrl({ platform, contestId, problem }: JudgeProblem): string {
  if (platform === 'AtCoder') return `https://atcoder.jp/contests/${contestId}/tasks/${problem}`;
  // Ids from 100000 up are gyms, which the problemset does not have.
  return Number(contestId) >= 100000
    ? `https://codeforces.com/gym/${contestId}/problem/${problem}`
    : `https://codeforces.com/problemset/problem/${contestId}/${problem}`;
}

/**
 * The page that solves a problem on this site, or null for platforms it cannot be done for.
 * Open it with a plain <a>, never next/link: the editor of the extension needs a fresh page.
 */
export function solvePath(platform: string, id: string): string | null {
  const p = isJudgePlatform(platform) && parseJudgeProblem(platform, id);
  if (!p) return null;
  return `/solve/${p.platform.toLowerCase()}/${p.contestId}/${p.problem}`;
}

/** The reverse of solvePath, from the segments of the address. */
export function judgeProblemFromPath(platform: string, contestId: string, problem: string): JudgeProblem | null {
  if (platform === 'codeforces') return parseJudgeProblem('Codeforces', `${contestId}/${problem}`);
  if (platform === 'atcoder' && isAtCoderOn()) return parseJudgeProblem('AtCoder', `${contestId}/${problem}`);
  return null;
}

/** One submission as the judge's public data shows it. Never what a browser claims. */
export interface JudgeSubmission {
  platform: JudgePlatform;
  problemId: string;
  submissionId: string;
  /** 'AC', 'WA', 'TLE', 'CE' …, or 'pending' while the judge is still working. */
  verdict: string;
  /** Unix seconds. */
  at: number;
  /** Codeforces only: the problem's title. */
  name?: string;
}

/** The part of an AtCoder id that names the problem: "abc042/arc058_a" and "arc058/arc058_a" are the same one. */
export function atCoderTask(id: string): string {
  return (id || '').replace(/::year:.*$/, '').trim().toLowerCase().replace(/^.*\//, '');
}

export function isSameJudgeProblem(platform: string, a: string, b: string): boolean {
  if (platform === 'AtCoder') return atCoderTask(a) === atCoderTask(b);
  const normalize = (id: string) => id.replace(/[\s/]/g, '').toUpperCase();
  return normalize(a) === normalize(b);
}
