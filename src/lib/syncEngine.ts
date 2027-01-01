import { ID_CHUNK, assignToStudents, chunksOf, getActiveMentees, getYearStudents } from './assign';
import { cleanCodeforcesHandle, cleanLeetCodeHandle } from './handles';
import type { PlatformSyncStatus, Task } from './types';
import { getDateOffsetIST, getTodayIST, toISTDateString } from './dateUtils';
import { DEFAULT_HEADERS, fetchWithTimeout, noteCFRateLimit, resetCFPace, scheduleCFCall } from './platformFetch';
import { addCodeforcesSubmission, createSolveIndex, isUnknownLeetCodeUser, leetCodeSolveIndex, type SolveIndex } from './solves';
import { fetchAllRows } from './fetchAllRows';
import { computeStreak, computeStreakMetrics, type StreakTask } from './streaks';
import { rollOutSheets } from './sheets';
import { checkAtCoder, completeSolvedTasks } from './verification';
import { createAdminSupabaseClient } from './supabase/admin';

interface CFInfoResult {
  ok: boolean;
  status: PlatformSyncStatus;
  info?: any;
  errorMsg?: string;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** A request gets this long, but never longer than the whole sync has left. */
const within = (ms: number, deadline: number) => Math.max(0, Math.min(ms, deadline - Date.now()));
const isLimit = (answer: any) => String(answer?.comment || '').toLowerCase().includes('limit');

// ─── Codeforces: fetch user info (rating) ───────────────────
async function fetchCFInfo(handle: string, deadline = Infinity, retries = 2): Promise<CFInfoResult> {
  const h = cleanCodeforcesHandle(handle);
  if (!h) {
    return { ok: false, status: 'missing', errorMsg: 'No Codeforces handle configured' };
  }
  let errorMsg = 'Codeforces API timed out';
  for (let attempt = 0; attempt <= retries && Date.now() < deadline; attempt++) {
    try {
      if (attempt > 0) await pause(500 * attempt);
      const res = await scheduleCFCall(() =>
        fetchWithTimeout(
          `https://codeforces.com/api/user.info?handles=${encodeURIComponent(h)}`,
          { headers: DEFAULT_HEADERS, next: { revalidate: 0 } },
          within(8000, deadline)
        )
      );
      const data = await res.json().catch(() => null);
      if (isLimit(data)) {
        noteCFRateLimit();
        errorMsg = 'Codeforces rate limit exceeded';
        continue;
      }
      if (res.ok && data?.status === 'OK' && data?.result?.length) {
        return { ok: true, status: 'ok', info: data.result[0] };
      }
      // Only Codeforces itself can say that somebody does not exist, not the error page of a server that is down
      if (data?.comment) {
        const isNotFound = String(data.comment).toLowerCase().includes('not found');
        return { ok: false, status: isNotFound ? 'private_or_not_found' : 'error', errorMsg: data.comment };
      }
      errorMsg = `Codeforces did not answer (HTTP ${res.status})`;
    } catch (err: any) {
      errorMsg = err?.name === 'AbortError' ? 'Codeforces API timed out' : err?.message || 'Network error querying Codeforces API';
    }
  }
  return { ok: false, status: 'error', errorMsg };
}

// ─── Codeforces: bulk user.info fetcher with bisect fallback ─
/**
 * Whoever is not in the answer has to be asked about alone. When Codeforces is down everybody left is marked as
 * not checked: asking about each of them would use up the time that the other platforms need.
 */
async function fetchCFInfoBatchMap(handles: string[], deadline = Infinity): Promise<Map<string, CFInfoResult>> {
  const results = new Map<string, CFInfoResult>();
  const byKey = new Map(handles.map((h) => cleanCodeforcesHandle(h)).filter(Boolean).map((h) => [h.toLowerCase(), h]));
  const uniqueHandles = Array.from(byKey.values());

  const TRIES = 3;
  let timeouts = 0;
  let failedChunks = 0;
  const isDown = () => timeouts >= 2 || failedChunks >= 2;

  async function resolveChunk(chunk: string[]): Promise<void> {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      if (attempt > 0) await pause(1000 * attempt);
      if (isDown() || Date.now() >= deadline) return;

      let res: Response;
      let data: any;
      try {
        const joined = chunk.map((h) => encodeURIComponent(h)).join(';');
        res = await scheduleCFCall(() =>
          fetchWithTimeout(
            `https://codeforces.com/api/user.info?handles=${joined}`,
            { headers: DEFAULT_HEADERS, next: { revalidate: 0 } },
            within(9000, deadline)
          )
        );
        data = await res.json().catch(() => null);
      } catch {
        timeouts++;
        continue;
      }
      timeouts = 0;

      if (isLimit(data)) {
        noteCFRateLimit();
        if (attempt === TRIES - 1) return;
        continue;
      }

      if (res.ok && data?.status === 'OK' && Array.isArray(data?.result)) {
        chunk.forEach((handle, idx) => {
          // Somebody who changed their handle comes back with the new one, in the same place
          const info =
            data.result.find((r: any) => r?.handle?.toLowerCase() === handle.toLowerCase()) ||
            (data.result.length === chunk.length ? data.result[idx] : null);
          if (info) results.set(handle.toLowerCase(), { ok: true, status: 'ok', info });
        });
        failedChunks = 0;
        return;
      }

      // One wrong handle spoils the whole request, so look for it in halves
      if (data?.status === 'FAILED') {
        if (chunk.length === 1) {
          const comment = String(data.comment || '');
          if (comment.toLowerCase().includes('not found')) {
            results.set(chunk[0].toLowerCase(), { ok: false, status: 'private_or_not_found', errorMsg: comment });
          }
          return;
        }
        const mid = Math.ceil(chunk.length / 2);
        await resolveChunk(chunk.slice(0, mid));
        await resolveChunk(chunk.slice(mid));
        return;
      }
    }
    failedChunks++;
  }

  const CHUNK_SIZE = 25;
  for (const chunk of chunksOf(uniqueHandles, CHUNK_SIZE)) await resolveChunk(chunk);

  if (isDown()) {
    for (const handle of uniqueHandles) {
      if (!results.has(handle.toLowerCase())) {
        results.set(handle.toLowerCase(), { ok: false, status: 'error', errorMsg: 'Codeforces did not answer' });
      }
    }
  }
  return results;
}

// ─── Codeforces: fetch latest contest ───────────────────────
/** Null when they never took part in one, undefined when Codeforces did not say. */
async function fetchCFRating(handle: string, deadline = Infinity, retries = 2): Promise<any> {
  const h = cleanCodeforcesHandle(handle);
  if (!h) return null;
  for (let attempt = 0; attempt <= retries && Date.now() < deadline; attempt++) {
    try {
      if (attempt > 0) await pause(500 * attempt);
      const res = await scheduleCFCall(() =>
        fetchWithTimeout(
          `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(h)}`,
          { headers: DEFAULT_HEADERS, next: { revalidate: 0 } },
          within(8000, deadline)
        )
      );
      const data = await res.json().catch(() => null);
      if (isLimit(data)) {
        noteCFRateLimit();
        continue;
      }
      if (!res.ok || data?.status !== 'OK' || !Array.isArray(data?.result)) continue;
      return data.result[data.result.length - 1] ?? null;
    } catch {}
  }
  return undefined;
}

interface CFSolvedResult {
  ok: boolean;
  count: number;
  solves?: SolveIndex;
}

// ─── Codeforces: count unique solved problems ───────────────
async function fetchCFSolved(handle: string, deadline = Infinity, retries = 3): Promise<CFSolvedResult> {
  const h = cleanCodeforcesHandle(handle);
  if (!h) return { ok: false, count: 0 };

  const PAGE_SIZE = 10000;
  const MAX_PAGES = 20; // Safety ceiling: up to 200,000 submissions
  const solved = new Set<string>();
  const solves = createSolveIndex();

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE + 1;
    let pageResult: any[] | null = null;
    let terminalFailure = false;

    for (let attempt = 0; attempt <= retries && Date.now() < deadline; attempt++) {
      try {
        if (attempt > 0) await pause(500 * attempt);
        const res = await scheduleCFCall(() =>
          fetchWithTimeout(
            `https://codeforces.com/api/user.status?handle=${encodeURIComponent(h)}&from=${from}&count=${PAGE_SIZE}`,
            { headers: DEFAULT_HEADERS, next: { revalidate: 0 } },
            within(15000, deadline)
          )
        );
        const data = await res.json().catch(() => null);
        if (isLimit(data)) {
          noteCFRateLimit();
          continue;
        }
        if (!res.ok) {
          if (data?.status === 'FAILED') {
            terminalFailure = true;
            break;
          }
          continue;
        }
        if (data?.status !== 'OK' || !Array.isArray(data?.result)) {
          terminalFailure = true;
          break;
        }
        pageResult = data.result;
        break;
      } catch {
        // retry on timeout/network error
      }
    }

    if (terminalFailure || pageResult === null) {
      return { ok: false, count: 0 };
    }

    for (const sub of pageResult) {
      addCodeforcesSubmission(solves, sub);
      if (sub.verdict === 'OK') {
        const key =
          sub.problem?.contestId && sub.problem?.index
            ? `${sub.problem.contestId}-${sub.problem.index}`
            : sub.problem?.problemsetName && sub.problem?.index
              ? `${sub.problem.problemsetName}-${sub.problem.index}`
              : sub.problem?.name || null;
        if (key) solved.add(key);
      }
    }

    if (pageResult.length < PAGE_SIZE) {
      return { ok: true, count: solved.size, solves };
    }
  }

  return { ok: true, count: solved.size, solves };
}

interface LCProfileResult {
  ok: boolean;
  status: PlatformSyncStatus;
  profile?: { totalSolved: number; rating?: number; globalRanking?: number };
  latestContest?: any;
  solves?: SolveIndex;
  errorMsg?: string;
}

// ─── LeetCode: fetch profile + contest history in ONE call ──
async function fetchLCCombined(handle: string, deadline = Infinity): Promise<LCProfileResult> {
  const h = cleanLeetCodeHandle(handle);
  if (!h) {
    return { ok: false, status: 'missing', errorMsg: 'No LeetCode handle configured' };
  }

  try {
    const res = await fetchWithTimeout(
      'https://leetcode.com/graphql',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...DEFAULT_HEADERS,
          Referer: 'https://leetcode.com',
        },
        body: JSON.stringify({
          query: `
            query getUserFull($username: String!) {
              matchedUser(username: $username) {
                submitStats: submitStatsGlobal {
                  acSubmissionNum {
                    difficulty
                    count
                  }
                }
              }
              userContestRanking(username: $username) {
                rating
                attendedContestsCount
                globalRanking
              }
              recentAcSubmissionList(username: $username, limit: 20) {
                titleSlug
                timestamp
              }
              userContestRankingHistory(username: $username) {
                attended
                problemsSolved
                totalProblems
                rating
                ranking
                contest {
                  title
                  startTime
                }
              }
            }
          `,
          variables: { username: h },
        }),
        next: { revalidate: 0 },
      },
      within(8000, deadline)
    );

    if (!res.ok) {
      return { ok: false, status: 'error', errorMsg: `LeetCode API responded with HTTP ${res.status}` };
    }

    const data = await res.json().catch(() => null);

    if (!data?.data?.matchedUser) {
      const isUnknown = isUnknownLeetCodeUser(data);
      return {
        ok: false,
        status: isUnknown ? 'private_or_not_found' : 'error',
        errorMsg:
          data?.errors?.[0]?.message ||
          (isUnknown ? 'LeetCode profile is private or username does not exist' : 'LeetCode sent an answer that could not be read'),
      };
    }

    const totalSolved =
      data.data.matchedUser.submitStats?.acSubmissionNum?.find((s: any) => s.difficulty === 'All')?.count || 0;
    const ranking = data.data.userContestRanking;
    const history = data.data.userContestRankingHistory;
    const attended = Array.isArray(history) ? history.filter((c: any) => c.attended) : [];
    const startOf = (c: any) => c.contest?.startTime || 0;
    const latestContest = attended.reduce((latest: any, c: any) => (!latest || startOf(c) >= startOf(latest) ? c : latest), null);

    return {
      ok: true,
      status: 'ok',
      profile: { totalSolved, rating: ranking?.rating, globalRanking: ranking?.globalRanking },
      latestContest,
      solves: leetCodeSolveIndex(data.data.recentAcSubmissionList),
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 'error',
      errorMsg: err?.name === 'AbortError' ? 'LeetCode API timed out' : err?.message || 'Network error querying LeetCode API',
    };
  }
}

// ─── Rollout Scheduled Tasks ────────────────────────────────
export async function rollOutDueTasks(supabase: any, targetDateIST?: string) {
  const scheduled = await rollOutScheduledTasks(supabase, targetDateIST);
  const sheets = await rollOutSheets(supabase, targetDateIST);
  return {
    rolledOutCount: scheduled.rolledOutCount + sheets.rolledOutCount,
    totalTasksCreated: scheduled.totalTasksCreated + sheets.totalTasksCreated,
    errors: [...scheduled.errors, ...sheets.errors],
  };
}

async function rollOutScheduledTasks(supabase: any, targetDateIST?: string) {
  if ((globalThis as any).__ocdRolloutRunning) {
    return { rolledOutCount: 0, totalTasksCreated: 0, errors: [] };
  }
  (globalThis as any).__ocdRolloutRunning = true;

  const todayIST = targetDateIST || getTodayIST();
  let rolledOutCount = 0;
  let totalTasksCreated = 0;
  const errors: string[] = [];

  try {
    const { data: pendingScheduled, error: fetchError } = await supabase
      .from('scheduled_tasks')
      .select('*')
      .eq('status', 'pending')
      .lte('scheduled_date', todayIST)
      .order('scheduled_date', { ascending: true });

    if (fetchError) {
      if (fetchError.code === '42P01' || fetchError.message?.includes('scheduled_tasks')) {
        return {
          rolledOutCount: 0,
          totalTasksCreated: 0,
          errors: ['scheduled_tasks table does not exist yet. Please run supabase/scheduled_tasks.sql.'],
        };
      }
      return { rolledOutCount: 0, totalTasksCreated: 0, errors: [fetchError.message] };
    }

    if (!pendingScheduled || pendingScheduled.length === 0) {
      return { rolledOutCount: 0, totalTasksCreated: 0, errors: [] };
    }

    for (const scheduled of pendingScheduled) {
      let isMine = false;
      try {
        const { data: claimed, error: claimError } = await supabase
          .from('scheduled_tasks')
          .update({
            status: 'rolled_out',
            rolled_out_at: new Date().toISOString(),
          })
          .eq('id', scheduled.id)
          .eq('status', 'pending')
          .select('id')
          .maybeSingle();

        if (claimError || !claimed) {
          continue;
        }
        isMine = true;

        let targetYear: string | null = scheduled.target_year || null;
        let problemId: string = scheduled.problem_slug_or_id;

        // How a year was saved before the database had a column for it. Only for those who may choose one:
        // the rest of a link can say this too
        const [withoutYear, oldYear] = problemId.split('::year:');
        if (!targetYear && oldYear !== undefined) {
          problemId = withoutYear;
          const { data: mentor, error } = await supabase.from('users').select('role').eq('id', scheduled.mentor_id).maybeSingle();
          if (error) throw new Error(error.message);
          if (['common_mentor', 'admin'].includes(mentor?.role)) targetYear = oldYear;
        }

        const studentIds = targetYear
          ? await getYearStudents(supabase, targetYear)
          : (await getActiveMentees(supabase, scheduled.mentor_id)).ids;

        totalTasksCreated += await assignToStudents(
          supabase,
          {
            assigned_by: scheduled.mentor_id,
            platform: scheduled.platform,
            problem_slug_or_id: problemId,
            assigned_date: scheduled.scheduled_date,
          },
          studentIds
        );
        rolledOutCount++;
      } catch (err: any) {
        errors.push(`Scheduled task ${scheduled.id}: ${err?.message || err}`);
        if (!isMine) continue;
        // Give it back, so that the next visit tries again. Who has it already is skipped then
        const { error } = await supabase.from('scheduled_tasks').update({ status: 'pending', rolled_out_at: null }).eq('id', scheduled.id);
        if (error) errors.push(`Scheduled task ${scheduled.id}: Could not be given back (${error.message})`);
      }
    }
  } catch (err: any) {
    errors.push(`Rollout error: ${err?.message || err}`);
  } finally {
    (globalThis as any).__ocdRolloutRunning = false;
  }

  return { rolledOutCount, totalTasksCreated, errors };
}

// ─── Paginated DB Helpers (Immune to Supabase 1000-row cap) ──
type StreakTaskRow = StreakTask & Pick<Task, 'id' | 'assigned_to'>;

/**
 * What the streaks are worked out from, per student: everyone's tasks, or only those
 * of `userIds`. Throws when a page is missing, because half of the tasks would look
 * like lost streaks.
 */
async function fetchStreakTasks(supabase: any, userIds?: string[]): Promise<Map<string, StreakTaskRow[]>> {
  const read = (ids?: string[]) =>
    fetchAllRows<StreakTaskRow>((from, to) => {
      const query = supabase.from('tasks').select('id, assigned_to, status, assigned_date, created_at, completed_at');
      return (ids ? query.in('assigned_to', ids) : query).order('id', { ascending: true }).range(from, to);
    });
  const rows = userIds && userIds.length > ID_CHUNK ? (await Promise.all(chunksOf(userIds).map(read))).flat() : await read(userIds);
  const byUser = new Map<string, StreakTaskRow[]>();
  for (const row of rows) {
    const list = byUser.get(row.assigned_to);
    if (list) list.push(row);
    else byUser.set(row.assigned_to, [row]);
  }
  return byUser;
}

export async function fetchAllUserStats(supabase: any): Promise<any[]> {
  const allRows: any[] = [];
  const PAGE_SIZE = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('user_stats')
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error || !data) break;
    allRows.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return allRows;
}

// What is saved about each platform. Left out when it did not answer, so that the last known numbers stay
const CF_CONTEST_COLUMNS = ['cf_latest_contest_name', 'cf_latest_contest_rank', 'cf_latest_contest_rating', 'cf_latest_contest_date'];
const CF_COLUMNS = ['cf_rating', 'cf_max_rating', 'cf_total_solved', ...CF_CONTEST_COLUMNS];
const LC_COLUMNS = [
  'lc_rating',
  'lc_total_solved',
  'lc_latest_contest_name',
  'lc_latest_contest_rank',
  'lc_latest_contest_rating',
  'lc_latest_contest_solved',
  'lc_latest_contest_date',
];

/**
 * For a handle that was changed: its numbers were those of another account, and they would stay
 * for as long as the platform does not answer. Throws when they cannot be cleared.
 */
export async function forgetStats(supabase: any, userId: string, changed: { codeforces: boolean; leetcode: boolean }): Promise<void> {
  const columns = [...(changed.codeforces ? CF_COLUMNS : []), ...(changed.leetcode ? LC_COLUMNS : [])];
  if (columns.length === 0) return;
  const empty = Object.fromEntries(columns.map((column) => [column, column.includes('_latest_') ? null : 0]));
  const { error } = await supabase.from('user_stats').update(empty).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

// ─── Compute User Stats for a single user ────────────────────
/** `incomplete`: a platform did not answer, or not to everything. Its columns are not in `statsPayload` then. */
export async function computeUserStats(
  supabase: any,
  u: any,
  preloadedMaxStreak?: number,
  preloadedCFInfo?: CFInfoResult | null,
  preloadedExistingStats?: any,
  deadline = Infinity
): Promise<{
  statsPayload: Record<string, any>;
  issue?: any;
  incomplete: boolean;
}> {
  const statsPayload: Record<string, any> = {
    user_id: u.id,
    synced_at: new Date().toISOString(),
    lc_rating: 0,
    lc_total_solved: 0,
    lc_latest_contest_name: null,
    lc_latest_contest_rank: null,
    lc_latest_contest_rating: null,
    lc_latest_contest_solved: null,
    lc_latest_contest_date: null,
    lc_status: 'unknown',
    lc_error_msg: null,
    cf_rating: 0,
    cf_max_rating: 0,
    cf_total_solved: 0,
    cf_latest_contest_name: null,
    cf_latest_contest_rank: null,
    cf_latest_contest_rating: null,
    cf_latest_contest_date: null,
    cf_status: 'unknown',
    cf_error_msg: null,
    current_streak: 0,
    max_streak: 0,
    last_solve_date: null,
  };

  const cfClean = cleanCodeforcesHandle(u.cf_handle);
  const lcClean = cleanLeetCodeHandle(u.lc_handle);
  let cfSolves: SolveIndex | undefined;
  let lcSolves: SolveIndex | undefined;
  let incomplete = false;
  const keepSaved = (columns: string[]) => {
    incomplete = true;
    for (const column of columns) delete statsPayload[column];
  };

  // Run Codeforces and LeetCode concurrently for this user without mutating outer status bindings
  const cfTask = async (): Promise<{ status: PlatformSyncStatus; errorMsg: string | null }> => {
    if (!cfClean) {
      return {
        status: 'missing',
        errorMsg: u.cf_handle ? 'Placeholder or invalid Codeforces handle' : 'No Codeforces handle configured',
      };
    }

    const cfInfoResult = preloadedCFInfo ?? (await fetchCFInfo(cfClean, deadline));

    if (cfInfoResult.ok && cfInfoResult.info) {
      statsPayload.cf_rating = cfInfoResult.info.rating || 0;
      statsPayload.cf_max_rating = cfInfoResult.info.maxRating || 0;

      const [cfLatest, cfSolvedResult] = await Promise.all([
        fetchCFRating(cfClean, deadline),
        fetchCFSolved(cfClean, deadline),
      ]);

      cfSolves = cfSolvedResult.solves;
      if (cfSolvedResult.ok) {
        statsPayload.cf_total_solved = cfSolvedResult.count;
      } else {
        keepSaved(['cf_total_solved']);
      }

      if (cfLatest) {
        statsPayload.cf_latest_contest_name = cfLatest.contestName;
        statsPayload.cf_latest_contest_rank = cfLatest.rank;
        statsPayload.cf_latest_contest_rating = cfLatest.newRating;
        statsPayload.cf_latest_contest_date = new Date(cfLatest.ratingUpdateTimeSeconds * 1000).toISOString();
      } else if (cfLatest === undefined) {
        keepSaved(CF_CONTEST_COLUMNS);
      }
    } else if (cfInfoResult.status === 'error') {
      keepSaved(CF_COLUMNS);
    }

    return {
      status: cfInfoResult.status,
      errorMsg: cfInfoResult.errorMsg || null,
    };
  };

  const lcTask = async (): Promise<{ status: PlatformSyncStatus; errorMsg: string | null }> => {
    if (!lcClean) {
      return {
        status: 'missing',
        errorMsg: u.lc_handle ? 'Placeholder or invalid LeetCode handle' : 'No LeetCode handle configured',
      };
    }

    const lcResult = await fetchLCCombined(lcClean, deadline);
    lcSolves = lcResult.solves;

    if (lcResult.ok && lcResult.profile) {
      statsPayload.lc_rating = lcResult.profile.rating || 0;
      statsPayload.lc_total_solved = lcResult.profile.totalSolved || 0;

      if (lcResult.latestContest) {
        statsPayload.lc_latest_contest_name = lcResult.latestContest.contest?.title;
        statsPayload.lc_latest_contest_rank = lcResult.latestContest.ranking;
        statsPayload.lc_latest_contest_rating = lcResult.latestContest.rating;
        statsPayload.lc_latest_contest_solved = lcResult.latestContest.problemsSolved;
        statsPayload.lc_latest_contest_date = lcResult.latestContest.contest?.startTime
          ? new Date(lcResult.latestContest.contest.startTime * 1000).toISOString()
          : null;
      }
    } else if (lcResult.status === 'error') {
      keepSaved(LC_COLUMNS);
    }

    return {
      status: lcResult.status,
      errorMsg: lcResult.errorMsg || null,
    };
  };

  const [cfOutcome, lcOutcome, atcoder] = await Promise.all([
    cfTask(),
    lcTask(),
    checkAtCoder(supabase, u, undefined, deadline === Infinity ? {} : { deadline }).catch((err) => {
      console.error(`[SyncEngine] Could not check AtCoder for ${u.id}:`, err);
      return { solves: undefined, check: undefined };
    }),
  ]);
  if (atcoder.check?.status === 'unavailable') incomplete = true;
  const cfStatus = cfOutcome.status;
  const cfErrorMsg = cfOutcome.errorMsg;
  const lcStatus = lcOutcome.status;
  const lcErrorMsg = lcOutcome.errorMsg;

  statsPayload.lc_status = lcStatus;
  statsPayload.lc_error_msg = lcErrorMsg;
  statsPayload.cf_status = cfStatus;
  statsPayload.cf_error_msg = cfErrorMsg;

  let issue: any = null;
  if (lcStatus !== 'ok' || cfStatus !== 'ok') {
    issue = {
      user_id: u.id,
      full_name: u.full_name,
      email: u.email,
      lc_handle: u.lc_handle || '',
      lc_status: lcStatus,
      lc_error_msg: lcErrorMsg,
      cf_handle: u.cf_handle || '',
      cf_status: cfStatus,
      cf_error_msg: cfErrorMsg,
    };
  }

  // ── Complete pending tasks the student has already solved ──
  await completeSolvedTasks(supabase, u.id, {
    Codeforces: cfSolves,
    LeetCode: lcSolves,
    AtCoder: atcoder.solves,
  }).catch((err) => {
    console.error(`[SyncEngine] Could not verify tasks of ${u.id}:`, err);
  });

  // ── Streak calculation (IST timezone) ──
  // Read only now: a sync takes minutes, and students complete tasks while it runs
  const streakTasks = (await fetchStreakTasks(supabase, [u.id])).get(u.id) || [];

  let existingMax = preloadedMaxStreak;
  let existingLastDate: string | null = preloadedExistingStats?.last_solve_date || null;
  if (existingMax === undefined) {
    const { data: existing } = await supabase
      .from('user_stats')
      .select('max_streak, last_solve_date')
      .eq('user_id', u.id)
      .maybeSingle();
    existingMax = existing?.max_streak || 0;
    existingLastDate = existing?.last_solve_date || null;
  }

  const streakMetrics = computeStreakMetrics(streakTasks, existingMax || 0, existingLastDate);
  statsPayload.current_streak = streakMetrics.current_streak;
  statsPayload.max_streak = streakMetrics.max_streak;
  statsPayload.last_solve_date = streakMetrics.last_solve_date;

  return { statsPayload, issue, incomplete };
}

// ─── Diagnostic Columns Check & Safe Upsert ───────────────────
let _hasDiagnosticsColumns: boolean | null = null;

const isMissingDiagnostics = (error: any) =>
  ['PGRST204', '42703'].includes(error?.code) && /(lc|cf)_(status|error_msg)/.test(error.message || '');

export async function checkDiagnosticsColumns(supabase: any): Promise<boolean> {
  if (_hasDiagnosticsColumns !== null) return _hasDiagnosticsColumns;
  try {
    const { error } = await supabase.from('user_stats').select('lc_status').limit(1);
    if (isMissingDiagnostics(error)) _hasDiagnosticsColumns = false;
    // Any other trouble says nothing about the columns, so the next one asks again
    else if (error) return true;
    else _hasDiagnosticsColumns = true;
  } catch {
    return true;
  }
  return _hasDiagnosticsColumns;
}

export function sanitizeStatsPayloadForDB(payload: Record<string, any>, hasDiagnostics: boolean) {
  const { id: _ignoreId, ...rest } = payload;
  if (hasDiagnostics) return rest;
  const copy = { ...rest };
  delete copy.lc_status;
  delete copy.lc_error_msg;
  delete copy.cf_status;
  delete copy.cf_error_msg;
  return copy;
}

export async function upsertUserStatsSafely(supabase: any, statsPayload: Record<string, any>) {
  const hasDiag = await checkDiagnosticsColumns(supabase);
  const dbPayload = sanitizeStatsPayloadForDB(statsPayload, hasDiag);

  let { data, error } = await supabase.from('user_stats').upsert(dbPayload, { onConflict: 'user_id' });

  if (isMissingDiagnostics(error)) {
    _hasDiagnosticsColumns = false;
    const fallbackPayload = sanitizeStatsPayloadForDB(statsPayload, false);
    const retry = await supabase.from('user_stats').upsert(fallbackPayload, { onConflict: 'user_id' });
    data = retry.data;
    error = retry.error;
  }

  return { data, error };
}

// ─── Instant Single-User Streak Recalculation (Zero external API) ────
/** Also returns whether missing today would be fine, which is not stored. Throws when something cannot be read or saved. */
export async function recalculateUserStreak(supabase: any, userId: string) {
  const [tasksByUser, { data: existingRow, error: readError }] = await Promise.all([
    fetchStreakTasks(supabase, [userId]),
    supabase.from('user_stats').select('*').eq('user_id', userId).maybeSingle(),
  ]);
  // Not the same as having no row: the best streak would be written over
  if (readError) throw new Error(readError.message);

  const tasks = tasksByUser.get(userId) || [];
  const streakMetrics = computeStreakMetrics(
    tasks,
    existingRow?.max_streak || 0,
    existingRow?.last_solve_date || null
  );

  if (existingRow) {
    const changed =
      existingRow.current_streak !== streakMetrics.current_streak ||
      existingRow.max_streak !== streakMetrics.max_streak ||
      existingRow.last_solve_date !== streakMetrics.last_solve_date;

    if (changed) {
      const { error } = await supabase
        .from('user_stats')
        .update({
          current_streak: streakMetrics.current_streak,
          max_streak: streakMetrics.max_streak,
          last_solve_date: streakMetrics.last_solve_date,
        })
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
    }
  } else {
    // Use yesterday's timestamp so a newly created user doesn't trick hasDailySyncRunTodayIST
    const { error } = await supabase.from('user_stats').upsert(
      {
        user_id: userId,
        current_streak: streakMetrics.current_streak,
        max_streak: streakMetrics.max_streak,
        last_solve_date: streakMetrics.last_solve_date,
        synced_at: new Date(Date.now() - 86400000).toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (error) throw new Error(error.message);
  }

  return { ...streakMetrics, safe_today: computeStreak(tasks).safeToday };
}

const RETRY_MS = 300;

/**
 * For after a solve was saved: the next check finds nothing new then, so a streak that is
 * not written now stays too low until the nightly sync. Tries twice, and returns null when
 * both fail. Never throws.
 */
export async function recalculateStreakSafely(supabase: any, userId: string) {
  try {
    return await recalculateUserStreak(supabase, userId).catch(async () => {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      return recalculateUserStreak(supabase, userId);
    });
  } catch (err: any) {
    console.error(`[SyncEngine] Could not recalculate the streak of ${userId}:`, err?.message || err);
    return null;
  }
}

// ─── Fast DB-Only Streak Sync for All Eligible Users (< 500ms) ──────
export async function syncAllUserStreaksFromDB(
  supabase: any,
  options?: { preloadedUsers?: any[]; preloadedStats?: any[] }
): Promise<{ updated: number; total: number; errors: string[] }> {
  const [users, statsList, tasksByUser] = await Promise.all([
    options?.preloadedUsers ??
      fetchAllRows((from, to) =>
        supabase
          .from('users')
          .select('id, year, roll_number, approval_status, role')
          .neq('role', 'admin')
          .order('id', { ascending: true })
          .range(from, to)
      ),
    options?.preloadedStats ? Promise.resolve(options.preloadedStats) : fetchAllUserStats(supabase),
    fetchStreakTasks(supabase),
  ]);

  const eligibleUsers = users.filter((u: any) => {
    if (u.role === 'admin' || u.approval_status === 'rejected') return false;
    const hasRoll = Boolean(u.roll_number && String(u.roll_number).trim() !== '');
    const hasYear = Boolean(u.year && String(u.year).trim() !== '');
    return hasRoll && hasYear;
  });

  const existingStatsMap = new Map<string, any>();
  (statsList || []).forEach((s: any) => existingStatsMap.set(s.user_id, s));

  // Only what was worked out here. The rest may have been synced since it was read
  const changedRows: Record<string, any>[] = [];
  const newRows: Record<string, any>[] = [];
  const yesterdayTimestamp = new Date(Date.now() - 86400000).toISOString();

  for (const u of eligibleUsers) {
    const existing = existingStatsMap.get(u.id);
    const streakMetrics = computeStreakMetrics(
      tasksByUser.get(u.id) || [],
      existing?.max_streak || 0,
      existing?.last_solve_date || null
    );

    const row = {
      user_id: u.id,
      current_streak: streakMetrics.current_streak,
      max_streak: streakMetrics.max_streak,
      last_solve_date: streakMetrics.last_solve_date,
    };

    if (!existing) {
      newRows.push({ ...row, synced_at: yesterdayTimestamp });
    } else if (
      existing.current_streak !== streakMetrics.current_streak ||
      existing.max_streak !== streakMetrics.max_streak ||
      existing.last_solve_date !== streakMetrics.last_solve_date
    ) {
      changedRows.push(row);
    }
  }

  let updated = 0;
  const errors: string[] = [];
  // Apart, because the rows of one request all need the same columns
  for (const rows of [...chunksOf(changedRows), ...chunksOf(newRows)]) {
    const { error } = await supabase.from('user_stats').upsert(rows, { onConflict: 'user_id' });
    if (error) errors.push(`Streaks: ${error.message}`);
    else updated += rows.length;
  }

  return { updated, total: eligibleUsers.length, errors };
}

/** Students whose streak was already checked today by this server. */
let checkedStreaks = { day: '', users: new Set<string>() };

/**
 * Ends the streaks that ran out, for the leaderboard.
 *
 * A solve updates that student's streak right away, so the only thing that can
 * change by itself is a running streak after a missed day. Only those students
 * are read, once a day per server. The daily sync still recalculates everyone.
 * Returns the stats with the new streaks in them.
 */
export async function expireStreaks(supabase: any, stats: any[]): Promise<any[]> {
  const today = getTodayIST();
  const yesterday = getDateOffsetIST(-1);
  if (checkedStreaks.day !== today) checkedStreaks = { day: today, users: new Set() };
  const { users: checked } = checkedStreaks;

  const missedADay = stats.filter(
    (s) => s.current_streak > 0 && s.last_solve_date && s.last_solve_date < yesterday && !checked.has(s.user_id)
  );
  if (missedADay.length === 0) return stats;

  const tasksByUser = await fetchStreakTasks(supabase, missedADay.map((s) => s.user_id));
  const changed = new Map<string, any>();
  await Promise.all(
    missedADay.map(async (s) => {
      const streak = computeStreakMetrics(tasksByUser.get(s.user_id) || [], s.max_streak, s.last_solve_date);
      // Unchanged when a freeze covered the day, or nothing was assigned
      if (streak.current_streak !== s.current_streak || streak.last_solve_date !== s.last_solve_date) {
        // Not when they solved something in the meantime, which has saved the right one
        const { error } = await supabase.from('user_stats').update(streak).eq('user_id', s.user_id).eq('last_solve_date', s.last_solve_date);
        if (error) throw new Error(error.message);
        changed.set(s.user_id, { ...s, ...streak });
      }
      checked.add(s.user_id);
    })
  );
  return stats.map((s) => changed.get(s.user_id) || s);
}

// ─── Sync Single User Stats on Demand (e.g. handle update) ───
export async function syncSingleUserStats(supabase: any, userId: string, deadline?: number) {
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('id, full_name, email, cf_handle, lc_handle')
    .eq('id', userId)
    .single();

  if (userError || !user) {
    return { success: false, error: userError?.message || 'User not found' };
  }

  const { data: existing } = await supabase.from('user_stats').select('*').eq('user_id', userId).maybeSingle();
  const { statsPayload, issue } = await computeUserStats(
    supabase,
    user,
    existing?.max_streak || 0,
    null,
    existing,
    deadline
  );

  const { error: upsertError } = await upsertUserStatsSafely(supabase, statsPayload);

  if (upsertError) {
    return { success: false, error: upsertError.message };
  }

  return { success: true, stats: { ...existing, ...statsPayload }, issue };
}

// ─── Sync Leaderboard Rankings ──────────────────────────────
export async function syncLeaderboardRankings(
  supabase: any,
  options?: {
    deadlineMs?: number;
    skipFreshHours?: number;
    force?: boolean;
  }
) {
  resetCFPace();
  let allUsers: any[];
  try {
    allUsers = await fetchAllRows((from, to) =>
      supabase
        .from('users')
        .select('id, full_name, email, year, roll_number, cf_handle, lc_handle, approval_status, role')
        .neq('role', 'admin')
        .order('id', { ascending: true })
        .range(from, to)
    );
  } catch (err: any) {
    return {
      synced: 0,
      total: 0,
      skippedFresh: 0,
      stoppedDueToTimeBudget: false,
      issues: [],
      errors: [err?.message || 'Failed to fetch users'],
    };
  }

  const users = allUsers.filter((u: any) => {
    if (u.role === 'admin' || u.approval_status === 'rejected') return false;
    const hasRoll = Boolean(u.roll_number && String(u.roll_number).trim() !== '');
    const hasYear = Boolean(u.year && String(u.year).trim() !== '');
    return hasRoll && hasYear;
  });

  // Clean up rejected/admin user_stats rows
  const { data: invalidUsers } = await supabase
    .from('users')
    .select('id')
    .or('role.eq.admin,approval_status.eq.rejected');

  if (invalidUsers && invalidUsers.length > 0) {
    for (const ids of chunksOf<string>(invalidUsers.map((u: any) => u.id))) {
      await supabase.from('user_stats').delete().in('user_id', ids);
    }
  }

  // Paginated pre-load of existing stats (fixes 1000-row truncation!)
  const existingStatsList = await fetchAllUserStats(supabase);

  const existingStatsMap = new Map<string, any>();
  existingStatsList.forEach((s: any) => existingStatsMap.set(s.user_id, s));

  // Phase 1 (< 0.5s): Immediately guarantee EVERY eligible user's IST streak is up to date!
  const errors: string[] = [];
  try {
    const streaks = await syncAllUserStreaksFromDB(supabase, {
      preloadedUsers: allUsers,
      preloadedStats: existingStatsList,
    });
    errors.push(...streaks.errors);
  } catch (err: any) {
    // Each of them gets another chance below
    errors.push(`Streaks: ${err?.message || err}`);
  }

  // Refresh existingStatsMap streak numbers in memory so any skipped user stays clean
  const freshCutoffMs =
    !options?.force && options?.skipFreshHours
      ? Date.now() - options.skipFreshHours * 60 * 60 * 1000
      : 0;

  let skippedFresh = 0;
  const usersToSync = users
    .filter((u: any) => {
      if (!freshCutoffMs) return true;
      const existing = existingStatsMap.get(u.id);
      if (existing?.synced_at && new Date(existing.synced_at).getTime() >= freshCutoffMs) {
        skippedFresh++;
        return false;
      }
      return true;
    })
    // Stale-first: never-synced or oldest-synced users always update first
    .sort((a: any, b: any) => {
      const aTime = existingStatsMap.get(a.id)?.synced_at ? new Date(existingStatsMap.get(a.id).synced_at).getTime() : 0;
      const bTime = existingStatsMap.get(b.id)?.synced_at ? new Date(existingStatsMap.get(b.id).synced_at).getTime() : 0;
      return aTime - bTime;
    });

  // Phase 2: Bulk fetch Codeforces user.info in batches of 25 (~3 seconds total instead of 175 calls!)
  const cfHandlesToCheck = usersToSync
    .map((u: any) => cleanCodeforcesHandle(u.cf_handle))
    .filter(Boolean) as string[];

  const cfInfoMap =
    options?.deadlineMs && Date.now() >= options.deadlineMs
      ? new Map<string, CFInfoResult>()
      : await fetchCFInfoBatchMap(cfHandlesToCheck, options?.deadlineMs);

  let synced = 0;
  let stoppedDueToTimeBudget = false;
  const issues: Array<{
    user_id: string;
    full_name: string;
    email: string;
    lc_handle: string;
    lc_status: PlatformSyncStatus;
    lc_error_msg?: string | null;
    cf_handle: string;
    cf_status: PlatformSyncStatus;
    cf_error_msg?: string | null;
  }> = [];

  const BATCH_SIZE = 4;
  for (let i = 0; i < usersToSync.length; i += BATCH_SIZE) {
    if (options?.deadlineMs && Date.now() >= options.deadlineMs) {
      stoppedDueToTimeBudget = true;
      break;
    }

    const batch = usersToSync.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (u: any) => {
        try {
          const existing = existingStatsMap.get(u.id);
          const cfClean = cleanCodeforcesHandle(u.cf_handle);
          const preloadedCFInfo = cfClean ? cfInfoMap.get(cfClean.toLowerCase()) || null : null;

          const { statsPayload, issue, incomplete } = await computeUserStats(
            supabase,
            u,
            existing?.max_streak || 0,
            preloadedCFInfo,
            existing,
            options?.deadlineMs
          );
          // Cut off, not refused: they come first in the next pass instead of counting as synced
          if (incomplete && options?.deadlineMs && Date.now() >= options.deadlineMs) {
            stoppedDueToTimeBudget = true;
            await recalculateStreakSafely(supabase, u.id);
            return;
          }
          if (issue) issues.push(issue);

          const { error: upsertError } = await upsertUserStatsSafely(supabase, statsPayload);

          if (upsertError) {
            errors.push(`${u.id}: ${upsertError.message}`);
          } else {
            synced++;
          }
        } catch (err: any) {
          errors.push(`${u.id}: ${err?.message || 'Unknown error'}`);
        }
      })
    );
  }

  return {
    synced,
    total: users.length,
    attempted: usersToSync.length,
    skippedFresh,
    stoppedDueToTimeBudget,
    issues,
    errors,
  };
}

// ─── Master Daily Sync: Rollout Scheduled Questions + Sync Rankings ─────────
export async function executeDailySync(options?: {
  supabaseClient?: any;
  source?: string;
  targetDateIST?: string;
  maxExecutionMs?: number;
  skipFreshHours?: number;
  force?: boolean;
}) {
  const supabase = options?.supabaseClient || createAdminSupabaseClient();
  const source = options?.source || 'cron';
  const targetDateIST = options?.targetDateIST || getTodayIST();
  const maxExecutionMs = options?.maxExecutionMs ?? 120_000;
  const deadlineMs = Date.now() + maxExecutionMs;

  console.log(`[AutoRefresh] Starting daily sync (date: ${targetDateIST}, source: ${source}, budget: ${maxExecutionMs}ms)...`);

  // Step 1: Roll out scheduled questions due today or earlier in IST
  const rolloutResult = await rollOutDueTasks(supabase, targetDateIST);

  // Step 2: Sync all IST streaks immediately + platform rankings within time budget
  const rankingsResult = await syncLeaderboardRankings(supabase, {
    deadlineMs,
    skipFreshHours: options?.skipFreshHours,
    force: options?.force,
  });

  const issueMsg =
    rankingsResult.issues.length > 0
      ? ` Detected ${rankingsResult.issues.length} profile(s) with private settings or invalid handles.`
      : '';

  const rolloutMsg =
    rolloutResult.rolledOutCount > 0
      ? ` Rolled out ${rolloutResult.rolledOutCount} scheduled question(s) (${rolloutResult.totalTasksCreated} mentee tasks assigned).`
      : ' No pending questions due for rollout.';

  const budgetNote = rankingsResult.stoppedDueToTimeBudget
    ? ' (Paused cleanly at time budget; remaining stale profiles queued for next pass.)'
    : '';

  const message = `Auto-sync complete: Synced ${rankingsResult.synced}/${rankingsResult.total} users.${rolloutMsg}${issueMsg}${budgetNote}`;

  const allErrors = [...rolloutResult.errors, ...rankingsResult.errors];

  if (allErrors.length > 0) {
    console.error(`[AutoRefresh] Daily sync encountered ${allErrors.length} errors (showing first 5):`, allErrors.slice(0, 5));
  }

  console.log(`[AutoRefresh] Finished daily sync: ${message}`);

  return {
    success: true,
    source,
    targetDateIST,
    timestamp: new Date().toISOString(),
    synced: rankingsResult.synced,
    total: rankingsResult.total,
    skippedFresh: rankingsResult.skippedFresh,
    partial: rankingsResult.stoppedDueToTimeBudget,
    rolledOutScheduledTasks: rolloutResult.rolledOutCount,
    createdMenteeTasks: rolloutResult.totalTasksCreated,
    issues: rankingsResult.issues,
    errors: allErrors.length > 0 ? allErrors : undefined,
    message,
  };
}

/** The result for a scheduled job, whose answer can end up in a log: how many had trouble, but not who. */
export function withoutPeople({ issues, errors, ...rest }: Awaited<ReturnType<typeof executeDailySync>>) {
  return { ...rest, issueCount: issues.length, errorCount: errors?.length ?? 0 };
}

// ─── First User Visit Daily Sync Trigger ──────────────────────────────────────
declare global {
  // eslint-disable-next-line no-var
  var __ocdLastSyncDateIST: string | undefined;
  // eslint-disable-next-line no-var
  var __ocdSyncRunning: boolean | undefined;
}

/**
 * Checks whether at least 80% of eligible users were synced today in IST.
 * Avoids false positives when a single user edits their profile after midnight IST.
 */
export async function hasDailySyncRunTodayIST(supabase: any, todayIST?: string): Promise<boolean> {
  const targetDate = todayIST || getTodayIST();
  if (globalThis.__ocdLastSyncDateIST === targetDate) {
    return true;
  }
  if (globalThis.__ocdSyncRunning) {
    return true;
  }

  try {
    const [{ count: eligibleCount }, statsList] = await Promise.all([
      supabase
        .from('users')
        .select('id', { count: 'exact', head: true })
        .neq('role', 'admin')
        .neq('approval_status', 'rejected')
        .not('roll_number', 'is', null)
        .not('year', 'is', null),
      fetchAllUserStats(supabase),
    ]);

    const syncedToday = statsList.filter(
      (s: any) => s.synced_at && toISTDateString(s.synced_at) === targetDate
    ).length;

    const threshold = Math.max(1, Math.floor((eligibleCount || statsList.length || 1) * 0.8));
    if (syncedToday >= threshold) {
      globalThis.__ocdLastSyncDateIST = targetDate;
      return true;
    }
  } catch (err) {
    console.error('[SyncEngine] Error checking last sync date:', err);
  }

  return false;
}

/**
 * Automatically triggers the daily sync in long-lived Node servers on first visit.
 * On Vercel Serverless, crons handle external LC/CF syncs cleanly while GET requests update
 * task rollouts and streaks synchronously so background tasks are never orphaned/killed mid-flight.
 */
export async function triggerDailySyncIfFirstVisitToday(supabase: any, todayIST?: string): Promise<boolean> {
  if (process.env.VERCEL) {
    return false;
  }

  const targetDate = todayIST || getTodayIST();
  const alreadyRun = await hasDailySyncRunTodayIST(supabase, targetDate);
  if (alreadyRun) {
    return false;
  }

  globalThis.__ocdSyncRunning = true;
  globalThis.__ocdLastSyncDateIST = targetDate;

  console.log(`[AutoRefresh] First user visit of today (${targetDate} IST)! Launching automatic daily sync in background...`);

  executeDailySync({
    supabaseClient: supabase,
    source: 'first_user_visit_of_day',
    targetDateIST: targetDate,
    skipFreshHours: 6,
  })
    .then((result) => {
      // The next visit goes on with the others
      if (result.partial) globalThis.__ocdLastSyncDateIST = undefined;
    })
    .catch((err) => {
      globalThis.__ocdLastSyncDateIST = undefined;
      console.error('[AutoRefresh] Background daily sync error on first visit:', err);
    })
    .finally(() => {
      globalThis.__ocdSyncRunning = false;
    });

  return true;
}
