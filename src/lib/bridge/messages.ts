import { isJudgePlatform } from '@/lib/judge';
import {
  FROM_EXTENSION,
  FROM_SITE,
  BRIDGE_VERSION,
  type BridgeSubmission,
  type ExtensionMessage,
  type LoadedProblem,
  type ProblemErrorCode,
  type SiteMessage,
} from './protocol';

const ERROR_CODES: readonly string[] = ['login_required', 'verification_required', 'not_found', 'network'] satisfies ProblemErrorCode[];
const JUDGE_URL = /^https:\/\/(?:[a-z0-9-]+\.)*(?:codeforces\.com|atcoder\.jp)(?:[/?#]|$)/i;

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const areStrings = (from: Fields, ...keys: string[]) => keys.every((key) => typeof from[key] === 'string');

/** Addresses end up in links, so only those of the judges are kept. */
const judgeUrl = (value: unknown): string => (typeof value === 'string' && JUDGE_URL.test(value) ? value : '');

function readProblem(p: unknown): LoadedProblem | null {
  if (!isObject(p) || !areStrings(p, 'platform', 'contestId', 'problem', 'title', 'statementHtml')) return null;
  if (!isJudgePlatform(p.platform as string)) return null;
  return {
    platform: p.platform as LoadedProblem['platform'],
    contestId: p.contestId as string,
    problem: p.problem as string,
    title: p.title as string,
    url: judgeUrl(p.url),
    timeLimit: typeof p.timeLimit === 'string' ? p.timeLimit : '',
    memoryLimit: typeof p.memoryLimit === 'string' ? p.memoryLimit : '',
    statementHtml: p.statementHtml as string,
    samples: Array.isArray(p.samples) ? p.samples.filter((s) => isObject(s) && areStrings(s, 'input', 'output')) : [],
    handle: typeof p.handle === 'string' && p.handle ? p.handle : null,
  };
}

function readSubmission(s: unknown): BridgeSubmission | null {
  if (!isObject(s) || !areStrings(s, 'platform', 'problemId', 'submissionId', 'verdict')) return null;
  if (!isJudgePlatform(s.platform as string) || !s.submissionId || !s.verdict) return null;
  return {
    platform: s.platform as BridgeSubmission['platform'],
    problemId: s.problemId as string,
    submissionId: s.submissionId as string,
    verdict: s.verdict as string,
    label: typeof s.label === 'string' && s.label ? s.label : (s.verdict as string),
    url: judgeUrl(s.url),
  };
}

export interface Received {
  message: ExtensionMessage;
  /** The version of the protocol the extension speaks. */
  v: number;
}

/** Reads one message of the extension. Null for anything else, or when its shape is wrong. */
export function readExtensionMessage(data: unknown): Received | null {
  if (!isObject(data) || data.source !== FROM_EXTENSION || !Number.isFinite(data.v)) return null;
  const v = data.v as number;
  switch (data.type) {
    case 'ready':
      return typeof data.version === 'string' ? { v, message: { type: 'ready', version: data.version } } : null;
    case 'problem': {
      const problem = readProblem(data.problem);
      return problem && { v, message: { type: 'problem', problem } };
    }
    case 'problem-error': {
      const code = (ERROR_CODES.includes(data.code as string) ? data.code : 'network') as ProblemErrorCode;
      const message = typeof data.message === 'string' ? data.message : '';
      return { v, message: { type: 'problem-error', code, message, url: judgeUrl(data.url) } };
    }
    case 'submission': {
      const submission = readSubmission(data.submission);
      return submission && { v, message: { type: 'submission', submission } };
    }
    case 'synced':
      return Number.isInteger(data.completed) ? { v, message: { type: 'synced', completed: data.completed as number } } : null;
    default:
      return null;
  }
}

/** Calls back for every message of the extension. Returns what stops it. */
export function listenToExtension(onMessage: (message: ExtensionMessage, v: number) => void): () => void {
  const receive = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const received = readExtensionMessage(event.data);
    if (received) onMessage(received.message, received.v);
  };
  window.addEventListener('message', receive);
  return () => window.removeEventListener('message', receive);
}

export function sendToExtension(message: SiteMessage): void {
  window.postMessage({ ...message, source: FROM_SITE, v: BRIDGE_VERSION }, location.origin);
}
