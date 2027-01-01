'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** Runs `onSeen` once, when the element first scrolls into view. */
export function watchOnce(el: Element, onSeen: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    onSeen();
    return () => {};
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      onSeen();
    },
    // A bit above the edge, but never more than the space under the last card: that one could not get there
    { rootMargin: `0px 0px -${Math.min(30, Math.round(window.innerHeight * 0.08))}px 0px` }
  );
  observer.observe(el);
  return () => observer.disconnect();
}

interface InViewProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  as?: 'div' | 'section' | 'article';
}

/** Holds the entrance animations inside it (rise, grow-x, grow-y, pop-in) until it is on screen. */
export default function InView({ children, className, style, as: Tag = 'div' }: InViewProps) {
  const ref = useRef<any>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => watchOnce(ref.current, () => setSeen(true)), []);

  return (
    <Tag ref={ref} className={className} style={style} data-waiting={seen ? undefined : ''}>
      {children}
    </Tag>
  );
}
