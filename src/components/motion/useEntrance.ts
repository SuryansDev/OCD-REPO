import { useEffect, useRef } from 'react';

/**
 * Class for a page's <main>. A page that is ready straight away rises in. One that showed
 * its skeleton first keeps its cards in place and only fades in what is inside them.
 */
export function useEntrance(ready: boolean): 'page-in' | 'content-in' {
  const sawSkeleton = useRef(false);

  useEffect(() => {
    if (ready) return;
    // Cached data arrives before the next frame, and then the skeleton was never visible
    const frame = requestAnimationFrame(() => {
      sawSkeleton.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return ready && sawSkeleton.current ? 'content-in' : 'page-in';
}
