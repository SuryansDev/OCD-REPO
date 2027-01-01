import { cleanAtCoderHandle, cleanCodeforcesHandle } from './handles';
import {
  isJudgePlatform,
  isSameJudgeProblem,
  judgeProblemId,
  parseJudgeProblem,
  type JudgePlatform,
  type JudgeSubmission,
} from './judge';
import { fetchAtCoderSubmissions, fetchCodeforcesSubmissions } from './judgeFeed';
import {
  getUnconfirmed,
  recheckFrom,
  saveConfirmed,
  settleUnconfirmed,
  type StoredSubmission,
} from './judgeSubmissions';
import { isMissingTable } from './sheets';
import { judgeSolveIndex } from './solves';
import { recalculateStreakSafely } from './syncEngine';
import type { UserProfile } from './types';
import { completeSolvedTasks } from './verification';

/** What the extension or the solve page reports to POST /api/submissions. */
export interface SubmissionReport {
  platform: JudgePlatform;
  problem_id: string;
  submission_id: string;
  /** 'AC' or a short code such as 'WA', 'TLE', 'CE'. Only a hint: the server asks the judge. */
  verdict: string;
}

/**
 * confirmed  the judge's public data says the same
 * waiting    not there yet (AtCoder's data can lag by minutes): ask again later
 * rejected   it is not a submission of this student's handle
 */
export interface SubmissionResult {
  status: 'confirmed' | 'waiting' | 'rejected';
  verdict: string;
  /** Tasks this submission completed just now. */
  completed: number;
  /** When it was sent, as the judge says. Only for confirmed ones. */
  submitted_at?: string;
  streak: { current_streak: number; max_streak: number } | null;
  message: string;
}

/** More than anybody needs while AtCoder's data lags. It keeps made-up ones from piling up. */
const MAX_UNCONFIRMED = 50;
const CODEFORCES_RETRY_MS = 1500;

export const TOO_MANY_WAITING = 'Too many of your AtCoder submissions are still waiting for AtCoder. Try again in a few minutes.';

/** Reads the body of POST /api/submissions. Null when anything in it is off. */
export function readSubmissionReport(body: any): SubmissionReport | null {
  if (!body || typeof body !== 'object') return null;
  const { platform, problem_id, submission_id, verdict } = body;
  if (typeof platform !== 'string' || !isJudgePlatform(platform)) return null;
  if (typeof problem_id !== 'string' || problem_id.length > 100) return null;
  const problem = parseJudgeProblem(platform, problem_id);
  if (!problem) return null;
  if (!/^[1-9]\d{0,17}$/.test(String(submission_id))) return null;
  if (typeof verdict !== 'string' || !/^[A-Z][A-Z_]{0,30}$/.test(verdict)) return null;
  return {
    platform,
    problem_id: judgeProblemId(problem),
    submission_id: String(submission_id),
    verdict,
  };
}

const answer = (status: SubmissionResult['status'], verdict: string, message: string): SubmissionResult => ({
  status,
  verdict,
  completed: 0,
  streak: null,
  message,
});

type Student = Pick<UserProfile, 'id' | 'cf_handle' | 'atcoder_handle'>;

const notFound = (platform: string, handle: string) =>
  `${platform} has no such submission by ${handle}. Submit with the handle from your profile.`;

/** The judge has confirmed it: complete the tasks it solves. `known` helps to find the first solve. */
async function finish(
  supabase: any,
  userId: string,
  { platform, problemId, verdict, at }: Pick<JudgeSubmission, 'platform' | 'problemId' | 'verdict' | 'at'>,
  known: JudgeSubmission[]
): Promise<SubmissionResult> {
  const submitted_at = new Date(at * 1000).toISOString();
  if (verdict !== 'AC') return { ...answer('confirmed', verdict, `${platform} says ${verdict}. It is recorded.`), submitted_at };

  const solves = judgeSolveIndex(known.filter((sub) => isSameJudgeProblem(platform, sub.problemId, problemId)));
  const { length: completed } = await completeSolvedTasks(supabase, userId, { [platform]: solves });
  const streak = completed > 0 ? await recalculateStreakSafely(supabase, userId) : null;
  return {
    status: 'confirmed',
    verdict,
    submitted_at,
    completed,
    streak: streak && { current_streak: streak.current_streak, max_streak: streak.max_streak },
    message:
      completed === 0 ? 'Accepted. It is recorded.' : `Accepted. ${completed === 1 ? 'Your task is' : `${completed} tasks are`} done!`,
  };
}

async function reportCodeforces(supabase: any, student: Student, report: SubmissionReport): Promise<SubmissionResult> {
  const { submission_id: id, verdict } = report;
  const handle = cleanCodeforcesHandle(student.cf_handle);
  if (!handle) return answer('rejected', verdict, 'Add your Codeforces handle in your profile, so your solves can count.');

  // Submission ids only ever grow, so there is no point in reading past this one
  const read = () =>
    fetchCodeforcesSubmissions(handle, (oldest) => Number(oldest.submissionId) <= Number(id), { attempts: 2, timeoutMs: 8000 });
  let feed = await read();
  const isNewest = () => feed.submissions.every((sub) => Number(sub.submissionId) < Number(id));
  if (feed.status === 'ok' && isNewest()) {
    // Codeforces' data can be a moment behind its own pages
    await new Promise((resolve) => setTimeout(resolve, CODEFORCES_RETRY_MS));
    feed = await read();
  }

  const found = feed.submissions.find((sub) => sub.submissionId === id);
  if (!found) {
    // Newer than everything there: the data is late, or it was made with another account. Asking again tells which
    if (feed.status === 'ok' && isNewest()) return answer('waiting', verdict, `Codeforces does not list this submission by ${handle} yet. It will be checked again.`);
    return feed.status === 'unavailable'
      ? answer('waiting', verdict, "Couldn't reach Codeforces just now. Your submission is safe there and will be checked again.")
      : answer('rejected', verdict, notFound('Codeforces', handle));
  }
  if (!isSameJudgeProblem('Codeforces', found.problemId, report.problem_id)) {
    return answer('rejected', found.verdict, 'That submission is for another problem.');
  }
  if (found.verdict === 'pending') return answer('waiting', 'pending', 'Codeforces is still judging it.');

  await saveConfirmed(supabase, student.id, handle, [found]);
  return finish(supabase, student.id, found, feed.submissions);
}

async function reportAtCoder(supabase: any, student: Student, report: SubmissionReport): Promise<SubmissionResult> {
  const { submission_id: id, verdict } = report;
  const handle = cleanAtCoderHandle(student.atcoder_handle);
  if (!handle) return answer('rejected', verdict, 'Add your AtCoder handle in your profile, so your solves can count.');

  const waiting = await getUnconfirmed(supabase, student.id);
  const known = waiting.find((row) => row.submission_id === id);
  if (known && !isSameJudgeProblem('AtCoder', known.problem_id, report.problem_id)) {
    return answer('rejected', verdict, 'That submission was already reported for another problem.');
  }
  if (!known) {
    if (waiting.length >= MAX_UNCONFIRMED) throw new Error(TOO_MANY_WAITING);
    // The time of the first report stands in for the real one until AtCoder's data has it
    const { data, error } = await supabase
      .from('judge_submissions')
      .insert({
        user_id: student.id,
        platform: 'AtCoder',
        problem_id: report.problem_id,
        submission_id: id,
        handle,
        verdict,
        submitted_at: new Date().toISOString(),
        verified: false,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error?.code === '23505') return answer('waiting', verdict, 'This submission is being checked already.');
    if (error) throw new Error(isMissingTable(error) ? 'AtCoder is not set up on this site yet.' : error.message);
    waiting.push(data as StoredSubmission);
  } else if (known.verdict !== verdict) {
    const { error } = await supabase
      .from('judge_submissions')
      .update({ verdict })
      .eq('id', known.id)
      .eq('verified', false);
    if (error) throw new Error(error.message);
  }

  // One answer of the feed settles everything that waits for the same handle
  const madeWith = known?.handle || handle;
  const rows = waiting.filter((row) => row.handle.toLowerCase() === madeWith.toLowerCase());
  const feed = await fetchAtCoderSubmissions(madeWith, recheckFrom(rows));
  const outcome = (await settleUnconfirmed(supabase, rows, feed)).get(id);

  if (outcome === 'confirmed') {
    const found = feed.submissions.find((sub) => sub.submissionId === id)!;
    return finish(supabase, student.id, found, feed.submissions);
  }
  if (outcome === 'rejected') {
    return answer('rejected', verdict, notFound('AtCoder', madeWith));
  }
  return answer('waiting', verdict, "AtCoder's public results can take a few minutes. This will be confirmed by itself.");
}

/**
 * One submission the extension saw on a judge. The report only says where to look:
 * nothing is completed or confirmed before the judge's own data shows it.
 */
export async function reportSubmission(supabase: any, student: Student, report: SubmissionReport): Promise<SubmissionResult> {
  const { data, error } = await supabase
    .from('judge_submissions')
    .select('*')
    .eq('user_id', student.id)
    .eq('platform', report.platform)
    .eq('submission_id', report.submission_id)
    .eq('verified', true)
    .maybeSingle();
  if (error && !isMissingTable(error)) throw new Error(error.message);

  const stored = data as StoredSubmission | null;
  if (stored) {
    if (!isSameJudgeProblem(report.platform, stored.problem_id, report.problem_id)) {
      return answer('rejected', stored.verdict, 'That submission is for another problem.');
    }
    const sub: JudgeSubmission = {
      platform: stored.platform,
      problemId: stored.problem_id,
      submissionId: stored.submission_id,
      verdict: stored.verdict,
      at: Date.parse(stored.submitted_at) / 1000,
    };
    return finish(supabase, student.id, sub, [sub]);
  }

  return report.platform === 'Codeforces'
    ? reportCodeforces(supabase, student, report)
    : reportAtCoder(supabase, student, report);
}
