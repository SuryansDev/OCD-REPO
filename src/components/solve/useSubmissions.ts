import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/components/Toast';
import { listenToExtension } from '@/lib/bridge/messages';
import type { BridgeSubmission } from '@/lib/bridge/protocol';
import { clearDashboardCache } from '@/lib/dashboardCache';
import { judgeProblemId, type JudgeProblem } from '@/lib/judge';
import type { SubmissionReport, SubmissionResult } from '@/lib/submissions';
import { isAccepted } from './marks';

/** When to ask again while the judge's public data lags, counted from the first answer. */
const ASK_AGAIN_AFTER_MS = [20_000, 60_000, 180_000, 360_000];

export type ReportState =
  /** Not sent: still being judged, or not accepted. */
  | 'none'
  | 'sending'
  | 'confirmed'
  | 'waiting'
  | 'rejected'
  /** The extension named an older submission for it, so this page cannot tell what the new one got. */
  | 'older'
  /** Gave up asking. The daily sync finds it. */
  | 'later';

export interface TrackedSubmission extends BridgeSubmission {
  report: ReportState;
  message: string;
  /** Tasks it completed. */
  completed: number;
}

/** The extension stops watching a submission after about four minutes. Then the server asks the judge. */
const NO_VERDICT_MS = 5 * 60_000;
/** As long as components/Confetti.tsx needs. */
const CONFETTI_MS = 6000;
/** The clocks of the judge and of the server are not quite the same. */
const CLOCK_SLACK_MS = 30_000;
/** The extension can need minutes to find the submission it just sent, but never longer. */
const LONGEST_SEARCH_MS = 5 * 60_000;

const isFinal = (verdict: string) => verdict !== 'pending';

type Answer = { result: SubmissionResult; /** Add it to Date.now() for the server's time. Null when unknown. */ clockOffset: number | null } | { refused: string } | 'unreachable';

async function send(report: SubmissionReport): Promise<Answer> {
  try {
    const res = await fetch('/api/submissions', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) {
      const serverTime = Date.parse(res.headers.get('date') ?? '');
      return { result: data, clockOffset: Number.isNaN(serverTime) ? null : serverTime - Date.now() };
    }
    // No refusal either: the login was being renewed, or it ran out
    if (res.status >= 500 || res.status === 429 || res.status === 401 || res.status === 408) return 'unreachable';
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

/** A submission is to one problem. When the extension names it for two, each has its own line and its own answer. */
const keyOf = ({ submissionId, problemId }: BridgeSubmission) => `${submissionId} ${problemId.toLowerCase()}`;

/**
 * Extensions up to 1.5.0 take the newest submission in the judge's list, which can be a moment behind. Then they name
 * an older one, and its verdict says nothing about what was just sent.
 */
function isOlder({ submitted_at }: SubmissionResult, clockOffset: number | null, openedAt: number, heardAt: number): boolean {
  const sentAt = Date.parse(submitted_at ?? '');
  if (Number.isNaN(sentAt)) return false;
  return clockOffset !== null && sentAt < Math.max(openedAt - CLOCK_SLACK_MS, heardAt - LONGEST_SEARCH_MS) + clockOffset;
}

/** Follows the submissions to this problem made from this page, and tells OCD about the accepted ones. */
export function useSubmissions(problem: JudgeProblem): Solves {
  const problemId = judgeProblemId(problem).toLowerCase();
  const [submissions, setSubmissions] = useState<TrackedSubmission[]>([]);
  const reported = useRef(new Set<string>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const watches = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** What the extension said last about each, and when it named it first. */
  const heard = useRef(new Map<string, { verdict: string; at: number }>());
  const openedAt = useRef(Date.now());
  const gone = useRef(false);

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
    const key = keyOf(submission);
    const patch = (change: Partial<TrackedSubmission>) =>
      setSubmissions((now) => now.map((s) => (keyOf(s) === key ? { ...s, ...change } : s)));
    const olderText = (completed = 0) =>
      `The extension found an older submission${completed > 0 ? ', and that one completed your assignment' : ''}. See on ${submission.platform} what the new one got.`;

    const known = heard.current.get(key);
    // Each submission is announced once. The same one again stands for a new one that was not in the judge's list yet
    if (known && !isFinal(verdict)) {
      setSubmissions((now) => [{ ...submission, submissionId: `${id} again ${now.length}`, url: '', report: 'older', message: olderText(), completed: 0 }, ...now]);
      return;
    }
    const heardAt = known?.at ?? Date.now();
    heard.current.set(key, { verdict, at: heardAt });

    setSubmissions((now) => {
      if (!now.some((s) => keyOf(s) === key)) return [{ ...submission, report: 'none', message: '', completed: 0 }, ...now];
      // What the server found on the judge stands, whatever the extension says later
      return now.map((s) => (keyOf(s) !== key || s.report === 'confirmed' || s.report === 'rejected' || s.report === 'older' ? s : { ...s, ...submission }));
    });

    const ask = async (tries: number) => {
      // It can have been judged since the last time
      const said = heard.current.get(key)?.verdict ?? verdict;
      const answer = await send({ platform: submission.platform, problem_id: submission.problemId, submission_id: id, verdict: isFinal(said) ? said : 'PENDING' });
      if (gone.current) {
        // The dashboard must not show a finished task as open
        if (answer !== 'unreachable' && 'result' in answer && (answer.result.streak || answer.result.completed > 0)) clearDashboardCache();
        return;
      }
      if (answer !== 'unreachable') {
        if ('refused' in answer) {
          patch({ report: 'rejected', message: answer.refused });
          return;
        }
        const { result } = answer;
        if (result.status !== 'waiting') {
          const older = result.status === 'confirmed'
            ? isOlder(result, answer.clockOffset, openedAt.current, heardAt)
            : /for another problem/.test(result.message);
          if (older) {
            // It can still have finished a task: then that was solved before, and there is nothing to celebrate
            if (result.streak || result.completed > 0) clearDashboardCache();
            patch({ report: 'older', message: olderText(result.completed) });
            return;
          }
          setSubmissions((now) =>
            now.map((s) => {
              if (keyOf(s) !== key) return s;
              // The server asks the judge itself, so it is right when the two do not agree
              const corrected = result.status === 'confirmed' && result.verdict && result.verdict !== s.verdict ? { verdict: result.verdict, label: isAccepted(result.verdict) ? 'Accepted' : result.verdict } : {};
              return { ...s, report: result.status, message: result.message, completed: result.completed, ...corrected };
            })
          );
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
    const report = () => {
      if (reported.current.has(key)) return;
      reported.current.add(key);
      patch({ report: 'sending' });
      ask(0);
    };

    const clearWatch = () => {
      const watch = watches.current.get(key);
      if (watch) clearTimeout(watch);
      watches.current.delete(key);
    };
    if (isFinal(verdict)) {
      clearWatch();
      if (isAccepted(verdict)) report();
    } else if (!watches.current.has(key)) {
      watches.current.set(key, setTimeout(report, NO_VERDICT_MS));
    }
  }, [onCompleted]);

  useEffect(() => {
    gone.current = false;
    const pending = timers.current;
    const watching = watches.current;
    const stop = listenToExtension((message) => {
      if (message.type === 'submission' && message.submission.problemId.toLowerCase() === problemId) track(message.submission);
    });
    return () => {
      gone.current = true;
      stop();
      pending.forEach((timer) => clearTimeout(timer));
      watching.forEach((timer) => clearTimeout(timer));
      watching.clear();
      clearTimeout(confettiTimer.current);
    };
  }, [problemId, track]);

  return { submissions, completed, celebrating };
}
