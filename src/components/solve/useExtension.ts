import { useCallback, useEffect, useRef, useState } from 'react';
import { listenToExtension, sendToExtension } from '@/lib/bridge/messages';
import {
  BRIDGE_VERSION,
  EXTENSION_ATTRIBUTE,
  type LoadedProblem,
  type OpenProblem,
  type ProblemErrorCode,
} from '@/lib/bridge/protocol';
import { judgeProblemId, judgeProblemUrl } from '@/lib/judge';

const HELLO_EVERY_MS = 150;
const GIVE_UP_MS = 1500;
/** It is there but slow to answer, for example while the browser starts. */
const GIVE_UP_WHEN_SEEN_MS = 6000;
const LOAD_TIMEOUT_MS = 40_000;

export interface ProblemError {
  code: ProblemErrorCode;
  message: string;
  url: string;
}

export type ExtensionState =
  | { step: 'looking' | 'missing' | 'outdated' | 'loading' }
  /** `error` is why the editor did not come, though the statement is known. */
  | { step: 'open'; problem: LoadedProblem; error: ProblemError | null }
  | { step: 'error'; error: ProblemError };

/** Every problem the extension has loaded on this page. Going back to one shows it at once. */
const loadedProblems = new Map<string, LoadedProblem>();
const loadedProblem = (problemId: string) => loadedProblems.get(problemId.toLowerCase()) ?? null;

/** Finds the extension and has it open `target`, which can change to another problem at any time. */
export function useExtension(target: OpenProblem, onSynced: (completed: number) => void): { state: ExtensionState; retry: () => void } {
  const [presence, setPresence] = useState<'looking' | 'missing' | 'outdated' | 'there'>('looking');
  /** To the last `open`, once there is one. */
  const [answer, setAnswer] = useState<{ id: string; error: ProblemError | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const latest = useRef({ target, onSynced });
  latest.current = { target, onSynced };

  useEffect(() => {
    const started = Date.now();
    const hello = () => {
      const seen = document.documentElement.hasAttribute(EXTENSION_ATTRIBUTE);
      if (Date.now() - started > (seen ? GIVE_UP_WHEN_SEEN_MS : GIVE_UP_MS)) {
        clearInterval(timer);
        setPresence(seen ? 'outdated' : 'missing');
      } else {
        sendToExtension({ type: 'hello' });
      }
    };
    const timer = setInterval(hello, HELLO_EVERY_MS);

    const stop = listenToExtension((message, v) => {
      clearInterval(timer);
      if (v < BRIDGE_VERSION) {
        setPresence('outdated');
        return;
      }
      setPresence('there');
      const { target: wanted } = latest.current;
      const id = judgeProblemId(wanted);
      if (message.type === 'problem') {
        const loaded = judgeProblemId(message.problem);
        loadedProblems.set(loaded.toLowerCase(), message.problem);
        if (loaded === id) setAnswer({ id, error: null });
      } else if (message.type === 'problem-error') {
        // It can be about the problem they were at before. It never takes a statement away, see below
        if (message.url && message.url !== judgeProblemUrl(wanted)) return;
        const { code, message: text, url } = message;
        setAnswer({ id, error: { code, message: text, url } });
      } else if (message.type === 'synced') {
        latest.current.onSynced(message.completed);
      }
    });
    hello();

    const close = () => sendToExtension({ type: 'close' });
    // Back to this page from the browser's memory: the panel was taken off it, so start afresh
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pagehide', close);
    window.addEventListener('pageshow', onShow);
    return () => {
      clearInterval(timer);
      stop();
      close();
      window.removeEventListener('pagehide', close);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  const id = judgeProblemId(target);
  useEffect(() => {
    if (presence !== 'there') return;
    setAnswer(null);
    sendToExtension({ type: 'open', ...latest.current.target });
    const timer = setTimeout(() => setAnswer((now) => now || { id, error: { code: 'network', message: '', url: '' } }), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [presence, id, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // Back from signing in or passing the check in another tab
  const error = answer?.id === id ? answer.error : null;
  const isSignedOut = presence === 'there' && loadedProblem(id)?.handle === null;
  const waitsForTab = isSignedOut || error?.code === 'login_required' || error?.code === 'verification_required';
  useEffect(() => {
    if (!waitsForTab) return;
    const onVisible = () => document.visibilityState === 'visible' && retry();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [waitsForTab, retry]);

  if (presence === 'missing' || presence === 'outdated') return { state: { step: presence }, retry };
  const problem = loadedProblem(id);
  if (problem) return { state: { step: 'open', problem, error }, retry };
  return { state: error ? { step: 'error', error } : { step: presence === 'there' ? 'loading' : 'looking' }, retry };
}
