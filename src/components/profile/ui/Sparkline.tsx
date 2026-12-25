import { useId } from 'react';
import styles from './ui.module.css';

interface SparklineProps {
  values: number[];
  /** Any CSS colour, for example `var(--series-cf)`. */
  color: string;
  /** Sets the size: the line fills it. */
  className?: string;
}

const W = 100;
const H = 32;
const PAD = 3;

/** The shape of a trend, with no axes. The exact numbers must be written next to it. */
export default function Sparkline({ values, color, className = 'h-8 w-full' }: SparklineProps) {
  const id = useId().replace(/:/g, '');
  if (values.length < 2) return null;

  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const points = values.map((v, i) => [(i / (values.length - 1)) * W, H - PAD - ((v - low) / span) * (H - PAD * 2)] as const);
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
  const [, endY] = points[points.length - 1];

  return (
    <span aria-hidden="true" className={`relative block ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`absolute inset-0 w-full h-full ${styles.reveal}`}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: color, stopOpacity: 0.28 }} />
            <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <path d={`${line}L${W} ${H}L0 ${H}Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" style={{ stroke: color }} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        className={`absolute right-0 w-1.5 h-1.5 -mt-[3px] -mr-[3px] rounded-full ${styles.end}`}
        style={{ top: `${(endY / H) * 100}%`, backgroundColor: color, boxShadow: `0 0 0 2px var(--surface)` }}
      />
    </span>
  );
}
