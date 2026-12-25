import { useRef, type CSSProperties } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '@/components/ThemeProvider';
import styles from './settings.module.css';

const THEMES = [
  { key: 'light', name: 'Light', icon: Sun },
  { key: 'dark', name: 'Dark', icon: Moon },
  { key: 'system', name: 'System', icon: Monitor },
] as const;

const BARS = [9, 15, 11, 20, 16, 25];

/** This page in small. Drawn in whole pixels so that it stays sharp. */
function Sketch({ mode, className = '' }: { mode: 'light' | 'dark'; className?: string }) {
  return (
    <span className={`${styles.sketch} ${className}`} data-mode={mode}>
      <span className={styles.nav}>
        <i style={{ width: 6, background: '#5c7cfa' }} />
        <i style={{ width: 18 }} />
        <i style={{ width: 12 }} />
        <i style={{ width: 6, marginLeft: 'auto' }} />
      </span>
      <span className={styles.card}>
        <b />
        <span className={styles.lines}>
          <i data-ink="" style={{ width: 22 }} />
          <i style={{ width: 16 }} />
        </span>
        <span className={styles.dots}>
          <i style={{ background: '#f97316' }} />
          <i style={{ background: '#10b981' }} />
          <i style={{ background: '#3b82f6' }} />
        </span>
      </span>
      <span className={styles.row}>
        <span className={`${styles.card} ${styles.chart}`}>
          {BARS.map((height, i) => (
            <i key={i} style={{ height, background: i % 2 ? '#3b82f6' : '#d97706' }} />
          ))}
        </span>
        <span className={`${styles.card} ${styles.list}`}>
          <i data-ink="" style={{ width: '70%' }} />
          <i style={{ width: '100%' }} />
          <i style={{ width: '85%' }} />
          <i style={{ width: '60%' }} />
        </span>
      </span>
    </span>
  );
}

export default function ThemePicker({ labelledBy }: { labelledBy: string }) {
  const { theme, setTheme } = useTheme();
  // The new theme spreads out from where you clicked
  const origin = useRef<{ x: number; y: number } | undefined>(undefined);

  const choose = (next: Theme) => setTheme(next, origin.current);

  return (
    <div role="group" aria-labelledby={labelledBy} className="relative grid grid-cols-3 gap-3" style={{ '--at': THEMES.findIndex((t) => t.key === theme) } as CSSProperties}>
      <span aria-hidden="true" className={styles.ring} />
      {THEMES.map(({ key, name, icon: Icon }) => {
        const active = key === theme;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              // Keyboard clicks have no pointer position: use the middle of the button
              origin.current = e.clientX > 0 ? { x: e.clientX, y: e.clientY } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
              choose(key);
            }}
            className="group min-w-0 rounded-[10px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 focus-visible:ring-offset-white dark:focus-visible:ring-offset-surface-900"
          >
            <span aria-hidden="true" className={styles.thumb}>
              {key !== 'dark' && <Sketch mode="light" className={key === 'system' ? styles.leftHalf : ''} />}
              {key !== 'light' && <Sketch mode="dark" className={key === 'system' ? styles.rightHalf : ''} />}
              {active && (
                <span className="pop-in absolute bottom-1.5 right-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-700 text-white">
                  <Check strokeWidth={3} className="h-3 w-3" />
                </span>
              )}
            </span>
            <span
              className={`mt-2 flex h-6 items-center gap-1.5 text-[13px] font-medium transition-colors ${
                active ? 'text-surface-900 dark:text-white' : 'text-surface-600 group-hover:text-surface-900 dark:text-surface-400 dark:group-hover:text-surface-100'
              }`}
            >
              <Icon aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 shrink-0" />
              {name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
