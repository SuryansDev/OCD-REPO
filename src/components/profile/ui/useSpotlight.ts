import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/components/motion/useReducedMotion';

/** Radius of the light in globals.css (.panel::before) */
const REACH = 340;

/**
 * Lights the border of the panels near the pointer. Put the returned ref on their container.
 * Only CSS variables change, so nothing re-renders. The look is in globals.css (.panel::before).
 */
export function useSpotlight<T extends HTMLElement>(): (el: T | null) => void {
  const [root, setRoot] = useState<T | null>(null);

  useEffect(() => {
    if (!root || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const lit = new Set<HTMLElement>();
    const paint = () => {
      frame = 0;
      const panels = Array.from(root.querySelectorAll<HTMLElement>('.panel'));
      // All reads, then all writes
      const boxes = panels.map((panel) => panel.getBoundingClientRect());
      panels.forEach((panel, i) => {
        const { left, top, right, bottom } = boxes[i];
        const near = x > left - REACH && x < right + REACH && y > top - REACH && y < bottom + REACH;
        if (near) {
          panel.style.setProperty('--mx', `${Math.round(x - left)}px`);
          panel.style.setProperty('--my', `${Math.round(y - top)}px`);
          lit.add(panel);
        } else if (lit.delete(panel)) {
          // Panels out of reach are left alone, so they are not drawn again
          panel.style.removeProperty('--mx');
          panel.style.removeProperty('--my');
        }
      });
      root.dataset.spotlight = '';
    };
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      frame ||= requestAnimationFrame(paint);
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      delete root.dataset.spotlight;
    };
    root.addEventListener('pointermove', move, { passive: true });
    root.addEventListener('pointerleave', leave);
    return () => {
      leave();
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', leave);
    };
  }, [root]);

  return setRoot;
}
