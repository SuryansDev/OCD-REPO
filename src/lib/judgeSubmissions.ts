import type { SubmissionFeed } from './judgeFeed';
import { fetchAtCoderSubmissions } from './judgeFeed';
import { isSameJudgeProblem, type JudgePlatform, type JudgeSubmission } from './judge';
import { isMissingTable } from './sheets';

/**
 * The table judge_submissions. A row is `verified` when its verdict and time came from
 * the judge. AtCoder's public data lags, so a submission the extension reported is
 * stored unconfirmed first, and tasks ignore it.
 */
export interface StoredSubmission {
  id: number;
  user_id: string;
  platform: JudgePlatform;
  problem_id: string;
  submission_id: string;
  handle: string;
  verdict: string;
  submitted_at: string;
  verified: boolean;
  created_at: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Writes what the judge says. Repeating it changes nothing. */
export async function saveConfirmed(supabase: any, userId: string, handle: string, submissions: JudgeSubmission[]) {
  if (submissions.length === 0) return;
  // Pages of a feed can overlap, and one upsert may not write the same row twice
  const unique = Array.from(new Map(submissions.map((sub) => [sub.submissionId, sub])).values());
  const { error } = await supabase.from('judge_submissions').upsert(
    unique.map((sub) => ({
      user_id: userId,
      platform: sub.platform,
      problem_id: sub.problemId,
      submission_id: sub.submissionId,
      handle,
      verdict: sub.verdict,
      submitted_at: new Date(sub.at * 1000).toISOString(),
      verified: true,
    })),
    { onConflict: 'user_id,platform,submission_id' }
  );
  // Without the table tasks can still be completed, there is just nothing to remember
  if (error && !isMissingTable(error)) throw new Error(error.message);
}

/** AtCoder submissions this student reported that are not in the public data yet. */
export async function getUnconfirmed(supabase: any, userId: string): Promise<StoredSubmission[]> {
  const { data, error } = await supabase
    .from('judge_submissions')
    .select('*')
    .eq('user_id', userId)
    .eq('platform', 'AtCoder')
    .eq('verified', false)
    .order('id', { ascending: true });
  if (error && !isMissingTable(error)) throw new Error(error.message);
  return data || [];
}

/** How far back to read (Unix seconds) so that a missing submission really is missing. */
export function recheckFrom(rows: Pick<StoredSubmission, 'created_at'>[]): number {
  return Math.min(...rows.map((row) => (Date.parse(row.created_at) - DAY_MS) / 1000));
}

export type Settled = 'confirmed' | 'waiting' | 'rejected';

/**
 * Compares unconfirmed submissions of one handle with the public data, which must have
 * been read from `recheckFrom(rows)` on. The judge always wins: verdict and time are
 * replaced by its own, and a submission for another problem is dropped. One without a
 * verdict there is dropped only after a day, because the data can lag.
 */
export async function settleUnconfirmed(
  supabase: any,
  rows: StoredSubmission[],
  feed: SubmissionFeed
): Promise<Map<string, Settled>> {
  const outcome = new Map<string, Settled>();
  for (const row of rows) {
    const found = feed.submissions.find((sub) => sub.submissionId === row.submission_id);
    const wrongProblem = found && !isSameJudgeProblem(row.platform, found.problemId, row.problem_id);
    const judged = found && found.verdict !== 'pending';
    const waitedTooLong = !judged && feed.status === 'ok' && Date.now() - Date.parse(row.created_at) > DAY_MS;

    if (wrongProblem || waitedTooLong) {
      const { error } = await supabase.from('judge_submissions').delete().eq('id', row.id).eq('verified', false);
      if (error) throw new Error(error.message);
      outcome.set(row.submission_id, 'rejected');
    } else if (judged) {
      await saveConfirmed(supabase, row.user_id, row.handle, [{ ...found, problemId: row.problem_id }]);
      outcome.set(row.submission_id, 'confirmed');
    } else {
      outcome.set(row.submission_id, 'waiting');
    }
  }
  return outcome;
}

/** Asks AtCoder Problems about these rows, whatever handles they were made with. */
export async function recheckAtCoder(supabase: any, rows: StoredSubmission[]) {
  const byHandle = new Map<string, StoredSubmission[]>();
  rows.forEach((row) => {
    const key = row.handle.toLowerCase();
    byHandle.set(key, [...(byHandle.get(key) || []), row]);
  });
  for (const mine of Array.from(byHandle.values())) {
    await settleUnconfirmed(supabase, mine, await fetchAtCoderSubmissions(mine[0].handle, recheckFrom(mine)));
  }
}
