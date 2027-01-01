'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const SHOW_AFTER_MS = 150;
const GIVE_UP_MS = 10_000;
const FINISH_MS = 260;

/** A click on a link to another page of this site, that will open in this tab. */
function opensAnotherPage(event: MouseEvent): boolean {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const link = (event.target as Element | null)?.closest?.('a');
  // A link inside a drawing (SVG) has an object as its href
  if (!link?.href || typeof link.href !== 'string' || (link.target && link.target !== '_self') || link.hasAttribute('download')) return false;
  let to: URL;
  try {
    to = new URL(link.href);
  } catch {
    return false;
  }
  return to.origin === location.origin && to.pathname + to.search !== location.pathname + location.search;
}

/** A thin bar at the top, only for page changes slow enough to notice. */
export default function RouteProgress() {
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const url = `${usePathname()}?${useSearchParams()}`;

  useEffect(() => {
    const clear = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    const onClick = (event: MouseEvent) => {
      if (!opensAnotherPage(event)) return;
      clear();
      timers.current = [
        setTimeout(() => setState('loading'), SHOW_AFTER_MS),
        // A redirect back to the same page never changes the address
        setTimeout(() => setState('idle'), GIVE_UP_MS),
      ];
    };
    document.addEventListener('click', onClick);
    return () => {
      clear();
      document.removeEventListener('click', onClick);
    };
  }, []);

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    setState((now) => (now === 'loading' ? 'done' : 'idle'));
    timers.current = [setTimeout(() => setState('idle'), FINISH_MS)];
  }, [url]);

  if (state === 'idle') return null;
  return <div aria-hidden="true" data-done={state === 'done' || undefined} className="route-progress" />;
}
