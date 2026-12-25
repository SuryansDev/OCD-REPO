'use client';

import { useRef } from 'react';
import { prefersReducedMotion } from './useReducedMotion';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

const SLIDE_MS = 520;

interface Spot {
  left: number;
  width: number;
}

interface Slide {
  from: Spot;
  to: Spot;
  startedAt: number;
}

/** The last slide of each pill. Kept outside React so the next page's navbar can carry it on. */
const slides = new Map<string, Slide>();

const frame = ({ left, width }: Spot) => ({ transform: `translateX(${left}px)`, width: `${width}px` });

/** Plays a slide from however far it has already got. */
function play(pill: HTMLElement, slide: Slide) {
  const elapsed = performance.now() - slide.startedAt;
  if (elapsed >= SLIDE_MS || prefersReducedMotion()) return;
  const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-spring').trim() || 'ease-out';
  const animation = pill.animate([frame(slide.from), frame(slide.to)], { duration: SLIDE_MS, easing });
  animation.currentTime = elapsed;
}

/** Where the pill is right now, so a second click starts from there instead of jumping. */
function currentSpot(pill: HTMLElement, row: HTMLElement, last: Slide): Spot {
  if (performance.now() - last.startedAt >= SLIDE_MS) return last.to;
  if (pill.getAnimations().length === 0) play(pill, last);
  const box = pill.getBoundingClientRect();
  return { left: box.left - row.getBoundingClientRect().left - row.clientLeft + row.scrollLeft, width: box.width };
}

/**
 * Put it in a `relative` row of links: it sits behind the one with data-active="true".
 * Every page mounts its own navbar, so a slide that is under way when the page changes
 * continues from the same point in the new one.
 */
export default function SlidingPill({ id, activeKey, className }: {
  id: string;
  activeKey: string | null;
  className: string;
}) {
  const pillRef = useRef<HTMLSpanElement>(null);

  useIsomorphicLayoutEffect(() => {
    const pill = pillRef.current;
    const row = pill?.parentElement;
    if (!row || !pill) return;

    const place = (canSlide: boolean) => {
      const active = row.querySelector<HTMLElement>('[data-active="true"]');
      // A row that is hidden at this screen size measures zero
      const to = active?.offsetWidth ? { left: active.offsetLeft, width: active.offsetWidth } : null;
      pill.style.opacity = to ? '1' : '0';
      if (!to) return;

      const last = slides.get(id);
      if (last && last.to.left === to.left && last.to.width === to.width) {
        Object.assign(pill.style, frame(to));
        if (pill.getAnimations().length === 0) play(pill, last);
        return;
      }

      const from = last && canSlide ? currentSpot(pill, row, last) : to;
      const slide = { from, to, startedAt: from === to ? -Infinity : performance.now() };
      pill.getAnimations().forEach((animation) => animation.cancel());
      Object.assign(pill.style, frame(to));
      slides.set(id, slide);
      play(pill, slide);
    };

    place(true);
    const observer = new ResizeObserver(() => place(false));
    observer.observe(row);
    // Not the pill itself: resizing what is being watched makes a loop
    row.querySelectorAll('[data-active]').forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [id, activeKey]);

  return <span ref={pillRef} aria-hidden="true" className={`absolute left-0 opacity-0 ${className}`} />;
}
