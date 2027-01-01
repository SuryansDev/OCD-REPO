'use client';

import { useEffect, useState } from 'react';
import { CloudOff, KeyRound, Laptop, PanelRight, RefreshCw, SearchX, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { ProblemErrorCode } from '@/lib/bridge/protocol';
import type { JudgePlatform } from '@/lib/judge';
import Notice from './Notice';
import type { ProblemError } from './useExtension';

const EXTENSION_URL = 'https://chromewebstore.google.com/detail/cf-side-editor/dklmgompoenpfjhajmccdgnljclmgmno';
const SMALL = 'py-2 px-4 text-xs';

function JudgeLink({ platform, url, primary = false }: { platform: JudgePlatform; url: string; primary?: boolean }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={`${primary ? 'btn-primary' : 'btn-secondary'} ${SMALL}`}>
      Open on {platform}
    </a>
  );
}

const isPhone = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  // An iPad says it is a Mac
  (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

/** The extension is not there, or does not answer in a way this page understands. */
export function ExtensionMissing({ outdated, platform, judgeUrl }: {
  outdated: boolean;
  platform: JudgePlatform;
  judgeUrl: string;
}) {
  const [phone, setPhone] = useState(false);
  useEffect(() => setPhone(isPhone()), []);

  if (phone) {
    return (
      <Notice icon={Laptop} title="Solving here needs a computer" actions={<JudgeLink platform={platform} url={judgeUrl} primary />}>
        The editor is a browser extension, and phones cannot run it. You can still read the problem on {platform}.
      </Notice>
    );
  }

  const reload = (label: string) => (
    <button type="button" onClick={() => location.reload()} className="font-semibold text-brand-600 dark:text-brand-400 hover:underline">
      {label}
    </button>
  );
  const install = (label: string) => (
    <a href={EXTENSION_URL} target="_blank" rel="noopener noreferrer" className={`btn-primary ${SMALL}`}>
      {label}
    </a>
  );

  if (outdated) {
    return (
      <Notice
        icon={RefreshCw}
        title="CF Side Editor is not answering"
        actions={<>{install('Get the newest version')}<JudgeLink platform={platform} url={judgeUrl} /></>}
      >
        {reload('Reload the page')} first. If this message stays, your version of the extension is too old for this page.
      </Notice>
    );
  }
  return (
    <Notice
      icon={PanelRight}
      title="Solve this problem right here"
      actions={<>{install('Add to Chrome')}<JudgeLink platform={platform} url={judgeUrl} /></>}
      footer={
        <>
          <p>Free in the Chrome Web Store, for Chrome, Edge, Brave and Arc on a computer.</p>
          <p>Installed it? {reload('Reload this page')}. If you once loaded it by hand, remove that old copy first.</p>
        </>
      }
    >
      CF Side Editor shows the statement here with a code editor beside it. It tests your C++ on the samples with nothing else to install, submits it with
      your own {platform} account, and your solve counts on OCD by itself.
    </Notice>
  );
}

const ERRORS: Record<ProblemErrorCode, { icon: LucideIcon; title: (judge: string) => string; text: (judge: string) => string; action: string | null }> = {
  login_required: {
    icon: KeyRound,
    title: (judge) => `Sign in to ${judge}`,
    text: (judge) => `${judge} only shows this problem to people who are signed in. Sign in there, then come back to this tab.`,
    action: 'Sign in',
  },
  verification_required: {
    icon: ShieldCheck,
    title: (judge) => `${judge} wants to check your browser`,
    text: () => 'Open it in a new tab and wait until the check is finished, then come back to this tab.',
    action: 'Finish the check',
  },
  not_found: {
    icon: SearchX,
    title: () => 'The problem did not open',
    text: (judge) => `${judge} did not show this problem just now. If trying again does not help, it may not be public.`,
    action: null,
  },
  network: {
    icon: CloudOff,
    title: () => 'The problem did not load',
    text: (judge) => `${judge} may be slow or down, or your connection was interrupted.`,
    action: null,
  },
};

export function ProblemErrorNotice({ error, platform, judgeUrl, signInUrl, onRetry }: {
  error: ProblemError;
  platform: JudgePlatform;
  judgeUrl: string;
  signInUrl: string;
  onRetry: () => void;
}) {
  const { icon, title, text, action } = ERRORS[error.code];
  const url = error.code === 'login_required' ? signInUrl : error.url || judgeUrl;
  // The extension knows more about it than this page, such as too many requests
  const said = error.code === 'network' ? error.message : '';
  return (
    <Notice
      icon={icon}
      title={title(platform)}
      actions={
        <>
          {action && (
            <a href={url} target="_blank" rel="noopener noreferrer" className={`btn-primary ${SMALL}`}>
              {action}
            </a>
          )}
          <button type="button" onClick={onRetry} className={`${action ? 'btn-secondary' : 'btn-primary'} ${SMALL}`}>
            Try again
          </button>
          {!action && <JudgeLink platform={platform} url={judgeUrl} />}
        </>
      }
    >
      {said || text(platform)}
    </Notice>
  );
}
