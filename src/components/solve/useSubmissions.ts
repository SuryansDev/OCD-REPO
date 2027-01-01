import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/components/Toast';
import { listenToExtension } from '@/lib/bridge/messages';
import type { BridgeSubmission } from '@/lib/bridge/protocol';
import { clearDashboardCache } from '@/lib/dashboardCache';
import { judgeProblemId, type JudgeProblem } from '@/lib/judge';
import type { SubmissionReport, SubmissionResult } from '@/lib/submissions';

/** When to ask again while the judge's public data lags, counted from the first answer. */
const ASK_AGAIN_AFTER_MS = [20_000, 60_000, 180_000, 360_000];

export type ReportState =
  /** Not sent: still being judged, or not accepted. */
  | 'none'
  | 'sending'
  | 'confirmed'
  | 'waiting'
  | 'rejected'
  /** Gave up asking. The daily sync finds it. */
  | 'later';

export interface TrackedSubmission extends BridgeSubmission {
  report: ReportState;
  message: string;
  /** Tasks it completed. */
  completed: number;
}

const CONFETTI_MS = 4500;

export const isAccepted = (verdict: string) => verdict === 'AC';
const isFinal = (verdict: string) => verdict !== 'pending';

type Answer = { result: SubmissionResult } | { refused: string } | 'unreachable';

async function send(report: SubmissionReport): Promise<Answer> {
  try {
    const res = await fetch('/api/submissions', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { result: data };
    if (res.status >= 500 || res.status === 429) return 'unreachable';
    return { refused: data?.error || 'OCD could not record this submission.' };
  } catch {
    return 'unreachable';
  }
}

interface Solves {
  /** Newest first. */
  submissions: TrackedSubmission[];
  /** How many of them completed an assignment. */
  completed: number;
  celebrating: boolean;
}

/** Follows the submissions to this problem made from this page, and tells OCD about the accepted ones. */
export function useSubmissions(problem: JudgeProblem): Solves {
  const problemId = judgeProblemId(problem).toLowerCase();
  const [submissions, setSubmissions] = useState<TrackedSubmission[]>([]);
  const reported = useRef(new Set<string>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const [completed, setCompleted] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const confettiTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onCompleted = useCallback((result: SubmissionResult) => {
    clearDashboardCache();
    setCompleted((n) => n + 1);
    setCelebrating(true);
    clearTimeout(confettiTimer.current);
    confettiTimer.current = setTimeout(() => setCelebrating(false), CONFETTI_MS);
    const days = result.streak?.current_streak ?? 0;
    toast.success(
      result.completed === 1 ? 'Assignment Completed!' : `${result.completed} Assignments Completed!`,
      days > 0 ? `Your streak is ${days} ${days === 1 ? 'day' : 'days'}.` : 'Great job! Keep up the momentum.'
    );
  }, []);

  const track = useCallback((submission: BridgeSubmission) => {
    const { submissionId: id, verdict } = submission;
    const patch = (change: Partial<TrackedSubmission>) =>
      setSubmissions((now) => now.map((s) => (s.submissionId === id ? { ...s, ...change } : s)));

    setSubmissions((now) => {
      const known = now.find((s) => s.submissionId === id);
      if (!known) return [{ ...submission, report: 'none', message: '', completed: 0 }, ...now];
      // A verdict never goes back to pending
      if (isFinal(known.verdict) && !isFinal(verdict)) return now;
      return now.map((s) => (s === known ? { ...s, ...submission } : s));
    });

    if (!isAccepted(verdict) || reported.current.has(id)) return;
    reported.current.add(id);

    const ask = async (tries: number) => {
      const answer = await send({ platform: submission.platform, problem_id: submission.problemId, submission_id: id, verdict });
      if (answer !== 'unreachable') {
        if ('refused' in answer) {
          patch({ report: 'rejected', message: answer.refused });
          return;
        }
        const { result } = answer;
        if (result.status !== 'waiting') {
          // The server asks the judge itself, so it is right when the two do not agree
          const corrected = result.status === 'confirmed' && result.verdict && result.verdict !== verdict ? { verdict: result.verdict, label: result.verdict } : {};
          patch({ report: result.status, message: result.message, completed: result.completed, ...corrected });
          if (result.status === 'confirmed' && result.completed > 0) onCompleted(result);
          return;
        }
      }
      if (tries >= ASK_AGAIN_AFTER_MS.length) {
        patch({ report: 'later' });
        return;
      }
      patch({ report: 'waiting' });
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        ask(tries + 1);
      }, ASK_AGAIN_AFTER_MS[tries] - (ASK_AGAIN_AFTER_MS[tries - 1] || 0));
      timers.current.add(timer);
    };
    patch({ report: 'sending' });
    ask(0);
  }, [onCompleted]);

  useEffect(() => {
    const pending = timers.current;
    const stop = listenToExtension((message) => {
      if (message.type === 'submission' && message.submission.problemId.toLowerCase() === problemId) track(message.submission);
    });
    return () => {
      stop();
      pending.forEach(clearTimeout);
      clearTimeout(confettiTimer.current);
    };
  }, [problemId, track]);

  return { submissions, completed, celebrating };
}
