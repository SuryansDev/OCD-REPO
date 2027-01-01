'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

export interface Segment<K extends string | number> {
  key: K;
  label: ReactNode;
  disabled?: boolean;
  /** Needed when the label is only an icon. */
  ariaLabel?: string;
}

interface SegmentedControlProps<K extends string | number> {
  items: ReadonlyArray<Segment<K>>;
  value: K;
  onChange: (key: K) => void;
  ariaLabel: string;
  /** `card` sits in the header of a card. */
  size?: 'card' | 'sm' | 'md' | 'lg';
  /** `tabs` for page sections, `toggle` for filters and options. */
  kind?: 'tabs' | 'toggle';
  /** Look of the sliding pill, and of the text on top of it. */
  pillClassName?: string;
  activeClassName?: string;
  className?: string;
}

const SIZES = {
  // On phones the buttons are taller, and the area that reacts to a tap taller still
  card: 'h-8 sm:h-6 px-2 text-xs max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-1',
  sm: 'px-2.5 py-1 text-[11px]',
  md: 'px-3 py-1.5 text-xs',
  lg: 'px-4 py-2.5 text-[13px]',
};

/** A row of choices with a pill that slides to the selected one. */
export default function SegmentedControl<K extends string | number>({
  items,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  kind = 'toggle',
  pillClassName = 'bg-white dark:bg-surface-700 shadow-sm',
  activeClassName = 'text-surface-900 dark:text-white',
  className = '',
}: SegmentedControlProps<K>) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useIsomorphicLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => {
      const active = row.querySelector<HTMLElement>('[data-active="true"]');
      const next = active ? { left: active.offsetLeft, width: active.offsetWidth } : null;
      setPill((now) => (now?.left === next?.left && now?.width === next?.width ? now : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    // Not the pill itself: resizing what is being watched makes a loop
    row.querySelectorAll('[data-active]').forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  }, [value, items]);

  return (
    <div
      ref={rowRef}
      role={kind === 'tabs' ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={`relative inline-flex items-center p-1 rounded-xl bg-surface-100 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 ${className}`}
    >
      {pill && (
        <span
          aria-hidden="true"
          className={`absolute left-0 inset-y-1 rounded-lg transition-[transform,width] duration-500 ease-spring ${pillClassName}`}
          style={{ width: pill.width, transform: `translateX(${pill.left}px)` }}
        />
      )}
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            data-active={active}
            aria-label={item.ariaLabel}
            {...(kind === 'tabs' ? { role: 'tab', 'aria-selected': active } : { 'aria-pressed': active })}
            onClick={() => onChange(item.key)}
            className={`relative z-[1] inline-flex items-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${SIZES[size]} ${
              active
                ? activeClassName
                : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
