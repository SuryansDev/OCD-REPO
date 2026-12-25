import CountUp from '@/components/motion/CountUp';
import styles from './skills.module.css';

const SIZE = 120;
const STROKE = 9;
const RADIUS = (SIZE - STROKE) / 2;
const AROUND = 2 * Math.PI * RADIUS;
/** Room for the two round ends and the space between them. */
const JOIN = STROKE + 2;

const asPercent = (value: number) => `${value}%`;

interface ArcProps {
  from: number;
  to: number;
  className: string;
  stroke?: number;
  delayMs?: number;
}

/** `from` and `to` are fractions of the circle, clockwise from the top. */
function Arc({ from, to, className, stroke = STROKE, delayMs = 0 }: ArcProps) {
  const whole = to - from >= 1;
  const length = whole ? AROUND : Math.max(0.01, (to - from) * AROUND - JOIN);
  const start = whole ? 0 : from * 360 + (JOIN / 2 / AROUND) * 360;
  return (
    <circle
      cx={SIZE / 2}
      cy={SIZE / 2}
      r={RADIUS}
      fill="none"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeDasharray={`${length} ${AROUND}`}
      transform={`rotate(${start - 90} ${SIZE / 2} ${SIZE / 2})`}
      className={`${styles.sweep} ${className}`}
      style={{ ['--length' as string]: length, ['--delay' as string]: `${delayMs}ms` }}
    />
  );
}

interface CompletionRingProps {
  completed: number;
  total: number;
  /** null when nothing has been assigned yet. */
  percent: number | null;
}

/** Completed against pending. The numbers next to it are its legend. */
export default function CompletionRing({ completed, total, percent }: CompletionRingProps) {
  const done = total > 0 ? Math.min(1, completed / total) : 0;

  return (
    <div className="relative w-[120px] h-[120px] shrink-0">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-full" aria-hidden="true">
        {total === 0 && (
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-surface-100 dark:stroke-surface-800" />
        )}
        {total > 0 && done < 1 && <Arc from={done} to={1} stroke={3} delayMs={450} className="stroke-amber-500" />}
        {done > 0 && <Arc from={0} to={done} className="stroke-emerald-500" />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="stat-value-lg">{percent === null ? '—' : <CountUp value={percent} format={asPercent} />}</span>
        <span className="stat-note">{percent === null ? 'none assigned' : 'done'}</span>
      </div>
    </div>
  );
}
