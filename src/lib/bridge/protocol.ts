import type { JudgePlatform } from '@/lib/judge';

/**
 * Messages between a page of this site and the CF Side Editor extension, sent with
 * window.postMessage to the page's own origin. The extension's half is in its
 * repository under extension/src/ocd/. Change both together.
 *
 * The page can only ask for a problem to be opened. Running and submitting code stays inside the
 * extension's own panel, where no script of the page can reach it.
 */
export const BRIDGE_VERSION = 2;
export const FROM_SITE = 'ocd-site';
export const FROM_EXTENSION = 'cf-side-editor';

/** Set on <html> by the extension as soon as it runs, before any message: its version. */
export const EXTENSION_ATTRIBUTE = 'data-cf-side-editor';
/** Set on <html> by the extension: how much room its panel takes on the right, e.g. "640px" or "0px". */
export const PANEL_WIDTH_VARIABLE = '--cf-side-editor-width';

export interface OpenProblem {
  platform: JudgePlatform;
  contestId: string;
  /** "A" on Codeforces, "abc300_a" on AtCoder. */
  problem: string;
  /** The extension can also open a problem as part of a contest. This site has none. */
  round: null;
}

export type SiteMessage =
  /** Is the extension there? Answered with "ready". Safe to repeat. */
  | { type: 'hello' }
  /**
   * Load this problem, answer with "problem" and mount the panel. From version 1.5.0 of the extension on,
   * another one can follow on the same page: it takes the place of the one before.
   */
  | ({ type: 'open' } & OpenProblem)
  /** The page shows no problem any more: take the panel off it. */
  | { type: 'close' };

export type ProblemErrorCode = 'login_required' | 'verification_required' | 'not_found' | 'network';

export interface LoadedProblem {
  platform: JudgePlatform;
  contestId: string;
  problem: string;
  title: string;
  url: string;
  timeLimit: string;
  memoryLimit: string;
  /**
   * The statement as the judge wrote it, with absolute addresses and without its header.
   * Formulas are still source text: $$$x$$$ on Codeforces, <var>x</var> on AtCoder.
   * It is a stranger's HTML: always clean it before showing it.
   */
  statementHtml: string;
  samples: Array<{ input: string; output: string }>;
  /** Who is signed in on the judge in this browser. Null when nobody is. */
  handle: string | null;
}

export interface BridgeSubmission {
  platform: JudgePlatform;
  /** The id as this site stores it: "1800A" or "abc300/abc300_a". */
  problemId: string;
  submissionId: string;
  /** 'pending' until the judge is done, then 'AC', 'WA', 'TLE', 'MLE', 'RE', 'CE' … */
  verdict: string;
  /** In words: "Wrong answer on test 3". */
  label: string;
  url: string;
}

export type ExtensionMessage =
  | { type: 'ready'; version: string }
  | { type: 'problem'; problem: LoadedProblem }
  /** `url` is the problem's address on the judge, as judgeProblemUrl writes it. */
  | { type: 'problem-error'; code: ProblemErrorCode; message: string; url: string }
  /** Sent when a submission is received by the judge, and again with its verdict. */
  | { type: 'submission'; submission: BridgeSubmission }
  /** Solves made on the judges' own pages were just reported to this site. `completed` tasks are done. */
  | { type: 'synced'; completed: number };

export type SiteEnvelope = SiteMessage & { source: typeof FROM_SITE; v: number };
export type ExtensionEnvelope = ExtensionMessage & { source: typeof FROM_EXTENSION; v: number };
