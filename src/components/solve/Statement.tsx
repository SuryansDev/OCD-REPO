'use client';

import { memo, useRef } from 'react';
import 'katex/dist/katex.min.css';
import './statement.css';
import { useIsomorphicLayoutEffect } from '@/components/motion/useIsomorphicLayoutEffect';
import type { JudgePlatform } from '@/lib/judge';
import { cleanStatement } from './cleanStatement';
import { sampleText, typeset } from './typeset';

const COPIED_MS = 1500;

async function copySample(event: React.MouseEvent<HTMLDivElement>) {
  const button = (event.target as Element).closest<HTMLButtonElement>('.copy-sample');
  const heading = button?.parentElement;
  const next = heading?.nextElementSibling;
  const pre = next?.matches('pre') ? next : next?.querySelector('pre');
  if (!button || !pre) return;
  const copied = await navigator.clipboard?.writeText(sampleText(pre)).then(() => true, () => false);
  button.textContent = copied ? 'Copied' : 'Not copied';
  setTimeout(() => (button.textContent = 'Copy'), COPIED_MS);
}

/** Memoised: React must not touch what the effect put in here. */
function Statement({ platform, html }: { platform: JudgePlatform; html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useIsomorphicLayoutEffect(() => {
    const statement = cleanStatement(html);
    typeset(statement, platform);
    ref.current?.replaceChildren(statement);
  }, [platform, html]);

  // The extension's variable hints look for this class and this id, the same as on the judges' own pages
  const names = platform === 'Codeforces' ? { className: 'ocd-statement problem-statement' } : { className: 'ocd-statement', id: 'task-statement' };
  return <div ref={ref} {...names} onClick={copySample} />;
}

export default memo(Statement);
