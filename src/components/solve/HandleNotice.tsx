import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { JudgePlatform } from '@/lib/judge';
import type { HandleProblem } from './handleCheck';

export const SIGN_IN_URL: Record<JudgePlatform, string> = {
  Codeforces: 'https://codeforces.com/enter',
  AtCoder: 'https://atcoder.jp/login',
};

/** Says before the first submission that solves will not count, and how to fix it. */
export default function HandleNotice({ problem, platform, signedInAs, expected }: {
  problem: HandleProblem;
  platform: JudgePlatform;
  signedInAs: string | null;
  expected: string | null | undefined;
}) {
  const profile = { href: '/profile?tab=personal', label: 'Open my profile', external: false };

  const { text, link, switched = false }: { text: ReactNode; link: { href: string; label: string; external: boolean } | null; switched?: boolean } = {
    signed_out: {
      text: <>You are not signed in to {platform} in this browser. Sign in there before you submit.</>,
      link: { href: SIGN_IN_URL[platform], label: `Sign in to ${platform}`, external: true },
    },
    not_supported: {
      text: <>OCD cannot save {platform} handles yet, so solves here will not count. Please tell an admin.</>,
      link: null,
    },
    no_handle: {
      text: <>Your OCD profile has no {platform} handle, so solves here will not count.</>,
      link: { ...profile, label: 'Add it' },
    },
    different: {
      text: <>You are signed in to {platform} as <b>{signedInAs}</b>, but your OCD profile says <b>{expected}</b>. Solves here will not count.</>,
      link: { ...profile, label: 'Fix my profile' },
      switched: true,
    },
  }[problem];

  return (
    <div role="alert" className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-[13px] leading-5 text-amber-900 dark:text-amber-200">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
      <p className="[overflow-wrap:anywhere]">
        {text}{' '}
        {link && (
          <a
            href={link.href}
            {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="font-semibold underline underline-offset-2 hover:no-underline whitespace-nowrap"
          >
            {link.label}
          </a>
        )}
        {/* The extension only looks again on a new page */}
        {switched && (
          <>
            {' '}or, if you switched accounts,{' '}
            <button type="button" onClick={() => location.reload()} className="font-semibold underline underline-offset-2 hover:no-underline whitespace-nowrap">
              reload this page
            </button>
          </>
        )}
      </p>
    </div>
  );
}
