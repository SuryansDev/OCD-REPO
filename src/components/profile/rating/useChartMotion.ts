import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { watchOnce } from '@/components/motion/InView';
import { prefersReducedMotion } from '@/components/motion/useReducedMotion';
import type { View } from './scale';

const TWEEN_MS = 650;

/** Glides from the view on screen to the next one, so changing range zooms instead of jumping. */
export function useGlidingView(target: View): View {
  const [view, setView] = useState(target);
  const current = useRef(target);
  const { t0, t1, lo, hi, right } = target;

  useEffect(() => {
    const from = current.current;
    const to: View = { t0, t1, lo, hi, right };
    const show = (next: View) => {
      current.current = next;
      setView(next);
    };
    if ((Object.keys(to) as (keyof View)[]).every((key) => from[key] === to[key])) return;
    if (prefersReducedMotion()) {
      show(to);
      return;
    }

    let start = 0;
    let frame = requestAnimationFrame(function step(now) {
      start ||= now;
      const progress = Math.min(1, (now - start) / TWEEN_MS);
      const eased = 1 - Math.pow(1 - progress, 4);
      const mix = (key: keyof View) => from[key] + (to[key] - from[key]) * eased;
      show(progress < 1 ? { t0: mix('t0'), t1: mix('t1'), lo: mix('lo'), hi: mix('hi'), right: mix('right') } : to);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [t0, t1, lo, hi, right]);

  return view;
}

export function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const [width, height] = [el.clientWidth, el.clientHeight];
      setSize((now) => (now.width === width && now.height === height ? now : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** True from the first time the element is on screen. */
export function useSeen(ref: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => (ref.current ? watchOnce(ref.current, () => setSeen(true)) : undefined), [ref]);
  return seen;
}
