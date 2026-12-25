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
    { rootMargin: '0px 0px -8% 0px' }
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
