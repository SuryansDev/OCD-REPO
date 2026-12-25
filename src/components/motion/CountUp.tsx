'use client';

import { useEffect, useRef } from 'react';
import { watchOnce } from './InView';
import { prefersReducedMotion } from './useReducedMotion';

interface CountUpProps {
  value: number;
  durationMs?: number;
  delayMs?: number;
  format?: (value: number) => string;
  className?: string;
}

const plain = (value: number) => String(value);

/** Counts to `value` when it scrolls into view, and from the old number to the new one when it changes. */
export default function CountUp({ value, durationMs = 900, delayMs = 0, format = plain, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    const show = (n: number) => {
      shown.current = n;
      el.textContent = formatRef.current(n);
    };
    if (prefersReducedMotion() || from === value) {
      show(value);
      return;
    }

    // Written straight to the element: re-rendering React on every frame would be slower
    let frame = 0;
    let start = 0;
    show(from);
    const step = (now: number) => {
      start ||= now + delayMs;
      const progress = Math.min(1, Math.max(0, (now - start) / durationMs));
      show(Math.round(from + (value - from) * (1 - Math.pow(1 - progress, 4))));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    const stopWatching = watchOnce(el, () => {
      frame = requestAnimationFrame(step);
    });
    return () => {
      stopWatching();
      cancelAnimationFrame(frame);
    };
  }, [value, durationMs, delayMs]);

  // The spoken value never counts, and the invisible copy stops the layout from shifting
  return (
    <span className={`relative inline-block tabular-nums ${className || ''}`}>
      <span className="opacity-0">{format(value)}</span>
      <span ref={ref} aria-hidden="true" className="absolute inset-0 whitespace-nowrap" />
    </span>
  );
}
