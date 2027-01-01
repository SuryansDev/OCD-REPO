'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { ArrowRight, CheckCircle2, CircleAlert } from 'lucide-react';
import ConfettiCelebration from '@/components/Confetti';
import { pickNextTask } from '@/components/dashboard/taskGroups';
import { toast } from '@/components/Toast';
import type { OpenProblem } from '@/lib/bridge/protocol';
import { clearDashboardCache } from '@/lib/dashboardCache';
import { judgeProblemId, judgeProblemUrl, parseJudgeProblem, solvePath, type JudgeProblem } from '@/lib/judge';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import type { Task } from '@/lib/types';
import { ExtensionMissing, ProblemErrorNotice } from './ExtensionNotice';
import { findHandleProblem, profileHandle } from './handleCheck';
import HandleNotice, { SIGN_IN_URL } from './HandleNotice';
import { isSolve, isSubmissionTo } from './marks';
import SolveHeader from './SolveHeader';
import styles from './solve.module.css';
import Statement from './Statement';
import SubmissionList from './SubmissionList';
import { useExtension, type ProblemError } from './useExtension';
import { useSubmissions } from './useSubmissions';
import { useViewer } from './useViewer';

const sameProblem = (platform: string, id: string, problem: JudgeProblem) => {
  const other = parseJudgeProblem(platform, id);
  return Boolean(other && other.platform === problem.platform && isSubmissionTo(problem, judgeProblemId(other)));
};

function StatementSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-3">
        {['w-full', 'w-[94%]', 'w-[70%]'].map((width) => <div key={width} className={`skeleton h-3.5 ${width}`} />)}
        <div className="skeleton h-4 w-24 !mt-8" />
        {['w-[97%]', 'w-[82%]'].map((width) => <div key={width} className={`skeleton h-3.5 ${width}`} />)}
        <div className="skeleton h-4 w-28 !mt-8" />
        <div className="skeleton h-32 w-full" />
      </div>
    </div>
  );
}

/** What to do after a solve: the next assignment. */
function NextUp({ href, title, solved }: { href: string; title: string; solved: string }) {
  const external = /^https?:/.test(href);
  return (
    <section className="rise flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-[13px] leading-5">
      <span className="inline-flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        {solved}
      </span>
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="group inline-flex items-center gap-1.5 min-w-0 ml-auto font-semibold text-surface-900 dark:text-surface-100 hover:text-brand-600 dark:hover:text-brand-400"
      >
        <span className="truncate">{title}</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
      </a>
    </section>
  );
}

/** The statement is known, maybe from before, but the extension did not bring its editor. */
function EditorMissing({ error, signInUrl, onRetry }: { error: ProblemError; signInUrl: string; onRetry: () => void }) {
  const signIn = error.code === 'login_required';
  const check = error.code === 'verification_required';
  const look = 'font-semibold text-brand-600 dark:text-brand-400 hover:underline';
  const isUpdated = /was updated/.test(error.message);
  return (
    <p role="alert" className="flex items-start gap-2 mb-4 text-[13px] leading-5 text-surface-600 dark:text-surface-300">
      <CircleAlert aria-hidden="true" className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
      <span>
        {isUpdated ? 'The extension was updated. ' : 'The editor did not load. '}
        {signIn && 'You are signed out of the judge. '}
        {check && 'The judge wants to check your browser. '}
        {signIn || check ? (
          <a href={signIn ? signInUrl : error.url || signInUrl} target="_blank" rel="noopener noreferrer" className={look}>
            {signIn ? 'Sign in' : 'Finish the check'}
          </a>
        ) : (
          <button type="button" onClick={isUpdated ? () => location.reload() : onRetry} className={look}>
            {isUpdated ? 'Reload this page' : 'Try again'}
          </button>
        )}
      </span>
    </p>
  );
}

/** The statement, with room for the extension's panel. */
export default function SolvePage({ problem }: { problem: JudgeProblem }) {
  const { platform } = problem;
  const problemId = judgeProblemId(problem);
  const solves = useSubmissions(problem);
  const { viewer, reload: reloadViewer } = useViewer();
  const { completed } = solves;
  useEffect(() => {
    if (completed > 0) reloadViewer();
  }, [completed, reloadViewer]);

  const onSynced = useCallback(
    (count: number) => {
      if (count <= 0) return;
      clearDashboardCache();
      toast.success(count === 1 ? 'Assignment Completed!' : `${count} Assignments Completed!`, 'Your solves were synced automatically.');
      reloadViewer();
    },
    [reloadViewer]
  );

  // ── The extension ──
  const target = useMemo<OpenProblem>(() => ({ ...problem, round: null }), [problem]);
  const { state, retry } = useExtension(target, onSynced);
  const loaded = state.step === 'open' ? state.problem : null;

  const judgeUrl = loaded?.url || judgeProblemUrl(problem);
  const title = loaded?.title || formatProblemTitle(problemId, platform);
  const limits = [loaded?.timeLimit, loaded?.memoryLimit].filter(Boolean).join(' · ');

  useEffect(() => {
    document.title = `${title} · OCD`;
  }, [title]);

  const submissions = solves.submissions.filter((s) => isSubmissionTo(problem, s.problemId));
  const accepted = submissions.some(isSolve);

  // ── Whether solves count ──
  const expected = viewer ? profileHandle(viewer.profile, platform) : null;
  const handleProblem = loaded && viewer && findHandleProblem(loaded.handle, expected);

  // Back from correcting the profile in another tab
  const waitsForProfile = handleProblem === 'different' || handleProblem === 'no_handle';
  useEffect(() => {
    if (!waitsForProfile) return;
    const onVisible = () => document.visibilityState === 'visible' && reloadViewer();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [waitsForProfile, reloadViewer]);

  // ── What comes next ──
  const nextUp = (() => {
    if (!completed || !viewer) return null;
    const next = pickNextTask(viewer.tasks.filter((t: Task) => !sameProblem(t.platform, t.problem_slug_or_id, problem)));
    return next
      ? {
          solved: 'Assignment done',
          title: `Next: ${formatProblemTitle(next.problem_slug_or_id, next.platform)}`,
          href: solvePath(next.platform, next.problem_slug_or_id) ?? getTaskLink(next),
        }
      : { solved: 'All assignments done', title: 'Back to the dashboard', href: '/dashboard' };
  })();

  const body = () => {
    switch (state.step) {
      case 'missing':
      case 'outdated':
        return <ExtensionMissing outdated={state.step === 'outdated'} platform={platform} judgeUrl={judgeUrl} />;
      case 'error':
        return (
          <ProblemErrorNotice
            error={state.error}
            platform={platform}
            judgeUrl={judgeUrl}
            signInUrl={SIGN_IN_URL[platform]}
            onRetry={retry}
          />
        );
      case 'open':
        return (
          <div key={problemId} className="fade-in">
            {state.error && <EditorMissing error={state.error} signInUrl={SIGN_IN_URL[platform]} onRetry={retry} />}
            <Statement platform={platform} html={state.problem.statementHtml} />
          </div>
        );
      default:
        return <StatementSkeleton label={`Loading the problem from ${platform}`} />;
    }
  };

  return (
    <>
      <div className={styles.page}>
        <div className={styles.column}>
          <SolveHeader
            title={title}
            limits={limits}
            platform={platform}
            judgeUrl={judgeUrl}
          />
          <main className="max-w-[780px] mx-auto px-4 sm:px-6 pt-5 pb-20">
            {limits && <p className={`${styles.narrow} mb-3 text-xs text-surface-500 dark:text-surface-400`}>{limits}</p>}
            <div className="space-y-2.5 mb-5 empty:hidden">
              {handleProblem && loaded && (
                <HandleNotice
                  problem={handleProblem}
                  platform={platform}
                  signedInAs={loaded.handle}
                  expected={expected}
                />
              )}
              {nextUp && <NextUp {...nextUp} />}
              <SubmissionList submissions={solves.submissions} platform={platform} />
            </div>
            {body()}
          </main>
        </div>
      </div>
      {solves.celebrating && <ConfettiCelebration />}
    </>
  );
}
