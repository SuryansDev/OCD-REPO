'use client';

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LayoutGrid, ListChecks, Palette, Trophy, User } from 'lucide-react';

export const PROFILE_TABS = ['overview', 'contests', 'tasks', 'personal', 'preferences'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

export const TAB_LABELS: Record<ProfileTab, string> = {
  overview: 'Overview',
  contests: 'Contests',
  tasks: 'Tasks and skills',
  personal: 'Personal info',
  preferences: 'Preferences',
};

const ICONS = { overview: LayoutGrid, contests: Trophy, tasks: ListChecks, personal: User, preferences: Palette };

interface ProfileTabsProps {
  active: ProfileTab;
  onChange: (tab: ProfileTab) => void;
  /** A key that is there but undefined is still loading, so its place is kept. */
  counts: Partial<Record<ProfileTab, string | null>>;
  showPreferences: boolean;
}

type Spots = Partial<Record<ProfileTab, { left: number; right: number }>>;

/**
 * Shows only one tab's part of a layer as wide as the row, so it can slide and resize without a layout change.
 * Both sides are measured from the left, so a row that changes width moves nothing.
 */
function windowOn(spot: Spots[ProfileTab], inset: number, radius: number) {
  if (!spot) return undefined;
  return `inset(0px calc(100% - ${spot.right - inset}px) 0px ${spot.left + inset}px round ${radius}px)`;
}

export default function ProfileTabs({ active, onChange, counts, showPreferences }: ProfileTabsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState<Spots>({});
  const [hover, setHover] = useState<{ tab: ProfileTab; on: boolean } | null>(null);
  const tabs = PROFILE_TABS.filter((tab) => tab !== 'preferences' || showPreferences);

  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const buttons = Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));
    const measure = () =>
      setSpots(Object.fromEntries(buttons.map((b) => [b.dataset.tab, { left: b.offsetLeft, right: b.offsetLeft + b.offsetWidth }])));
    measure();
    const observer = new ResizeObserver(measure);
    buttons.forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  }, [showPreferences]);

  // On phones the row scrolls sideways: bring the chosen tab to the middle
  useEffect(() => {
    const box = scroller.current;
    const tab = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!box || !tab) return;
    box.scrollTo({ left: tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }, [active]);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(active) + step + tabs.length) % tabs.length];
    onChange(next);
    row.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div ref={scroller} className="relative -mx-4 px-1 sm:-mx-3 sm:px-0 overflow-x-auto scrollbar-none">
      <div
        ref={row}
        role="tablist"
        aria-label="Profile sections"
        onKeyDown={onKeyDown}
        onPointerLeave={() => setHover((now) => now && { ...now, on: false })}
        className="relative flex w-max min-w-full h-10"
      >
        <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-px bg-[color:var(--hairline)]" />
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 top-1 bottom-1.5 bg-surface-900/[0.05] dark:bg-white/[0.06] ease-smooth ${
            hover?.on ? 'transition-[clip-path,opacity] duration-300' : 'opacity-0 transition-opacity duration-200'
          }`}
          style={{ clipPath: hover ? windowOn(spots[hover.tab], 0, 8) : undefined }}
        />
        {tabs.map((tab) => {
          const Icon = ICONS[tab];
          const selected = tab === active;
          const count = counts[tab];
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              data-tab={tab}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover({ tab, on: true })}
              className={`relative inline-flex items-center gap-2 h-full px-3 pb-0.5 text-[13px] font-medium whitespace-nowrap rounded-lg transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                selected
                  ? 'text-surface-900 dark:text-white'
                  : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
              }`}
            >
              <Icon
                className="w-4 h-4 transition-colors duration-200"
                strokeWidth={1.75}
                style={selected ? { color: 'var(--accent)' } : undefined}
              />
              {TAB_LABELS[tab]}
              {count && <span className="text-xs font-normal tabular-nums text-surface-500 dark:text-surface-400">{count}</span>}
              {tab in counts && count === undefined && (
                <span aria-hidden="true" className={`skeleton !rounded h-3 ${tab === 'tasks' ? 'w-12' : 'w-4'}`} />
              )}
            </button>
          );
        })}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-0.5 pointer-events-none transition-[clip-path] duration-500 ease-spring"
          style={{ backgroundColor: 'var(--accent)', clipPath: windowOn(spots[active], 12, 1) ?? 'inset(0 100% 0 0)' }}
        />
      </div>
    </div>
  );
}
