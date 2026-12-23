import { getCp31Problem } from './cp31';
import { toISTDateString } from './dateUtils';
import { fetchAllRows } from './fetchAllRows';
import { cleanCodeforcesHandle, cleanLeetCodeHandle } from './handles';
import {
  fetchCodeforcesSolves,
  fetchLeetCodeSolves,
  normalizeCodeforcesId,
  normalizeLeetCodeSlug,
  normalizeTitle,
  type SolveIndex,
  type SolveStatus,
} from './solves';
import type { Task } from './types';

export type VerifiedPlatform = 'Codeforces' | 'LeetCode';
export type PlatformCheck = { platform: VerifiedPlatform; pending: number; status: SolveStatus | 'missing_handle' };
type PendingTask = Pick<Task, 'id' | 'platform' | 'problem_slug_or_id' | 'assigned_date' | 'created_at'>;
export type CompletedTask = PendingTask & { completed_at: string };

/** Contest ids of a Div. 1 / Div. 2 pair are next to each other. */
const SISTER_CONTEST_DISTANCE = 2;

/** Every time (Unix seconds) the student got this task's problem accepted. */
export function findSolveTimes(task: Pick<Task, 'platform' | 'problem_slug_or_id'>, solves: SolveIndex): number[] {
  if (task.platform === 'LeetCode') {
    return solves.byId.get(normalizeLeetCodeSlug(task.problem_slug_or_id)) || [];
  }

  const id = normalizeCodeforcesId(task.problem_slug_or_id);
  const direct = solves.byId.get(id) || [];
  const title = getCp31Problem(id)?.title;
  if (!title) return direct;

  const contestId = parseInt(id, 10);
  const sister = (solves.byName.get(normalizeTitle(title)) || [])
    .filter((s) => s.contestId !== contestId && Math.abs(s.contestId - contestId) <= SISTER_CONTEST_DISTANCE)
    .map((s) => s.at);
  return [...direct, ...sister];
}

/**
 * When a task counts as completed: the first accepted submission on or after the
 * day it was assigned.
 *
 * A problem solved before it was assigned counts at the moment of assignment.
 * That keeps the student's streak alive without rewriting past days, and
 * completed_at === created_at marks it so the weekly leaderboard can skip it.
 */
export function getCompletionTime(
  task: Pick<Task, 'assigned_date' | 'created_at'>,
  solveTimes: number[]
): string | null {
  if (solveTimes.length === 0) return null;
  const fresh = solveTimes
    .filter((at) => toISTDateString(new Date(at * 1000)) >= task.assigned_date)
    .sort((a, b) => a - b);
  return fresh.length > 0 ? new Date(fresh[0] * 1000).toISOString() : task.created_at;
}

export function matchSolvedTasks(
  tasks: PendingTask[],
  solves: Partial<Record<VerifiedPlatform, SolveIndex>>
): CompletedTask[] {
  return tasks.flatMap((task) => {
    const index = solves[task.platform as VerifiedPlatform];
    const completed_at = index && getCompletionTime(task, findSolveTimes(task, index));
    return completed_at ? [{ ...task, completed_at }] : [];
  });
}

async function fetchPendingTasks(supabase: any, userId: string): Promise<PendingTask[]> {
  return fetchAllRows((from, to) =>
    supabase
      .from('tasks')
      .select('id, platform, problem_slug_or_id, assigned_date, created_at')
      .eq('assigned_to', userId)
      .eq('status', 'Pending')
      .in('platform', ['Codeforces', 'LeetCode'])
      .order('id', { ascending: true })
      .range(from, to)
  );
}

async function saveCompleted(supabase: any, completed: CompletedTask[]): Promise<CompletedTask[]> {
  const saved: CompletedTask[] = [];
  const CHUNK = 20;
  for (let i = 0; i < completed.length; i += CHUNK) {
    const chunk = completed.slice(i, i + CHUNK);
    const results = await Promise.all(
      chunk.map((task) =>
        supabase
          .from('tasks')
          .update({ status: 'Completed', completed_at: task.completed_at })
          .eq('id', task.id)
          .eq('status', 'Pending')
      )
    );
    results.forEach(({ error }: any, n: number) => {
      if (error) throw new Error(error.message);
      saved.push(chunk[n]);
    });
  }
  return saved;
}

/** Completes pending tasks using submissions that were already downloaded. */
export async function completeSolvedTasks(
  supabase: any,
  userId: string,
  solves: Partial<Record<VerifiedPlatform, SolveIndex>>
): Promise<CompletedTask[]> {
  if (!solves.Codeforces && !solves.LeetCode) return [];
  const pending = await fetchPendingTasks(supabase, userId);
  return saveCompleted(supabase, matchSolvedTasks(pending, solves));
}

/** Checks one student's pending tasks against Codeforces and LeetCode right now. */
export async function verifyUserTasks(
  supabase: any,
  user: { id: string; cf_handle: string | null; lc_handle: string | null }
): Promise<{ completed: CompletedTask[]; checks: PlatformCheck[] }> {
  const pending = await fetchPendingTasks(supabase, user.id);
  const cfTasks = pending.filter((t) => t.platform === 'Codeforces');
  const lcTasks = pending.filter((t) => t.platform === 'LeetCode');
  const solves: Partial<Record<VerifiedPlatform, SolveIndex>> = {};
  const checks: PlatformCheck[] = [];

  const check = async (platform: VerifiedPlatform, tasks: PendingTask[], handle: string, run: () => Promise<any>) => {
    if (tasks.length === 0) return;
    if (!handle) {
      checks.push({ platform, pending: tasks.length, status: 'missing_handle' });
      return;
    }
    const result = await run();
    solves[platform] = result.solves;
    checks.push({ platform, pending: tasks.length, status: result.status });
  };

  const cfHandle = cleanCodeforcesHandle(user.cf_handle);
  const lcHandle = cleanLeetCodeHandle(user.lc_handle);
  await Promise.all([
    check('Codeforces', cfTasks, cfHandle, () =>
      fetchCodeforcesSolves(cfHandle, cfTasks.map((t) => t.problem_slug_or_id))
    ),
    check('LeetCode', lcTasks, lcHandle, () => fetchLeetCodeSolves(lcHandle)),
  ]);

  return { completed: await saveCompleted(supabase, matchSolvedTasks(pending, solves)), checks };
}

/** What to tell the student. Never blames them for a platform that is down. */
export function describeVerification(
  completedCount: number,
  checks: PlatformCheck[],
  hasSelfCheckTasks: boolean
): { outcome: 'verified' | 'unavailable' | 'attention' | 'nothing_new'; message: string } {
  const names = (status: PlatformCheck['status']) =>
    checks.filter((c) => c.status === status).map((c) => c.platform).join(' and ');
  const down = names('unavailable');
  const missing = names('missing_handle');
  const hidden = names('not_found');

  const notes = [
    down && `Couldn't reach ${down} just now, so some tasks weren't checked. Your solves are safe: try again in a few minutes.`,
    missing && `Add your ${missing} handle in your profile so those tasks can be checked.`,
    hidden && `Couldn't read your ${hidden} submissions. Check the handle in your profile and that your submissions are public.`,
  ].filter(Boolean);

  if (completedCount > 0) {
    const done = `Verified ${completedCount} ${completedCount === 1 ? 'task' : 'tasks'}!`;
    return { outcome: 'verified', message: [done, ...notes].join(' ') };
  }
  if (notes.length > 0) return { outcome: down ? 'unavailable' : 'attention', message: notes.join(' ') };
  if (checks.length === 0) {
    return {
      outcome: 'nothing_new',
      message: hasSelfCheckTasks
        ? 'Your pending tasks are CSES or YouTube ones. Tick them off in the table yourself.'
        : 'No pending tasks to verify.',
    };
  }
  return { outcome: 'nothing_new', message: 'No new accepted submissions yet. Keep solving!' };
}
