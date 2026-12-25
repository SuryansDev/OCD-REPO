'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import CountUp from '@/components/motion/CountUp';
import styles from './skills.module.css';

type Difficulty = 'Easy' | 'Medium' | 'Hard';

const LOOK: Record<Difficulty, { swatch: string; fill: string }> = {
  Easy: { swatch: 'bg-emerald-600 dark:bg-emerald-500', fill: 'fill-emerald-600 dark:fill-emerald-500' },
  Medium: { swatch: 'bg-amber-500', fill: 'fill-amber-500' },
  Hard: { swatch: 'bg-rose-600 dark:bg-rose-500', fill: 'fill-rose-600 dark:fill-rose-500' },
};

const withCommas = (value: number) => value.toLocaleString();

const HEIGHT = 88;
const GAP = 2;
/** Square plus gap, in whole pixels so that every square is sharp. */
const STEPS = [12, 11, 10, 9, 8, 7, 6];
const PROBLEMS_PER_SQUARE = [1, 2, 5, 10, 20];

/** The largest squares that show every problem in the given width. */
function fitGrid(counts: number[], width: number) {
  for (const per of PROBLEMS_PER_SQUARE) {
    const squares = counts.map((count) => Math.ceil(count / per));
    const needed = squares.reduce((sum, n) => sum + n, 0);
    const [first, second] = STEPS.map((step) => ({
      per,
      squares,
      step,
      columns: Math.floor((width + GAP) / step),
      rows: Math.floor((HEIGHT + GAP) / step),
      left: (width + GAP) % step,
    })).filter((grid) => grid.columns * grid.rows >= needed);
    // One size down when that brings the grid clearly closer to the right edge
    if (first) return second && first.left - second.left > 3 ? second : first;
  }
  return null;
}

/** Outline of the squares from `start` to `end`, counted down each column and then to the right. */
function regionPath(start: number, end: number, rows: number, step: number): string {
  const block = (column: number, columns: number, top: number, bottom: number) =>
    columns > 0 && bottom > top
      ? `M${column * step} ${top * step}h${columns * step}v${(bottom - top) * step}h${-columns * step}z`
      : '';
  const first = Math.floor(start / rows);
  const last = Math.floor(end / rows);
  if (first === last) return block(first, 1, start % rows, end % rows);
  const firstFull = start % rows === 0 ? first : first + 1;
  return (
    (firstFull > first ? block(first, 1, start % rows, rows) : '') +
    block(firstFull, last - firstFull, 0, rows) +
    block(last, 1, 0, end % rows)
  );
}

interface SolvedGridProps {
  easy: number;
  medium: number;
  hard: number;
  total: number;
}

/** One small square for every problem solved on LeetCode, coloured by difficulty. */
export default function SolvedGrid({ easy, medium, hard, total }: SolvedGridProps) {
  const id = useId().replace(/:/g, '');
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<Difficulty | null>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setWidth(box.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const parts = ([['Easy', easy], ['Medium', medium], ['Hard', hard]] as const).map(([name, count]) => ({
    name,
    count,
    percent: total > 0 ? Math.round((count / total) * 100) : 0,
  }));

  const grid = width > 0 ? fitGrid(parts.map((p) => p.count), width) : null;
  let drawn = 0;
  const regions = grid
    ? parts.map((part, i) => {
        const start = drawn;
        drawn += grid.squares[i];
        return { name: part.name, path: regionPath(start, drawn, grid.rows, grid.step) };
      })
    : [];

  return (
    <div onMouseLeave={() => setActive(null)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-3">
        <h3 className="text-[13px] font-semibold leading-5 text-surface-900 dark:text-surface-100">Solved by difficulty</h3>
        <p className="stat-note">{!grid || grid.per === 1 ? 'Each square is one problem' : `Each square is ${grid.per} problems`}</p>
      </div>

      <div ref={boxRef} style={{ height: HEIGHT }}>
        {grid && (
          <svg
            width={grid.columns * grid.step - GAP}
            height={grid.rows * grid.step - GAP}
            role="img"
            aria-label={parts.map((p) => `${p.name}: ${withCommas(p.count)} solved, ${p.percent}%`).join('. ')}
            className="block"
          >
            <defs>
              {[...parts.map((p) => p.name), 'Empty' as const].map((name) => (
                <pattern key={name} id={`${id}${name}`} width={grid.step} height={grid.step} patternUnits="userSpaceOnUse">
                  <rect
                    width={grid.step - GAP}
                    height={grid.step - GAP}
                    rx={grid.step > 8 ? 2 : 1.5}
                    className={name === 'Empty' ? 'fill-surface-100 dark:fill-surface-800/70' : LOOK[name].fill}
                  />
                </pattern>
              ))}
            </defs>
            <path d={regionPath(0, grid.columns * grid.rows, grid.rows, grid.step)} fill={`url(#${id}Empty)`} />
            <g className={styles.uncover}>
              {regions.map((region) => (
                <path
                  key={region.name}
                  d={region.path}
                  fill={`url(#${id}${region.name})`}
                  onMouseEnter={() => setActive(region.name)}
                  className={`transition-opacity duration-200 ${active && active !== region.name ? 'opacity-25' : ''}`}
                />
              ))}
            </g>
          </svg>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 mt-3">
        {parts.map((part) => (
          <button
            key={part.name}
            type="button"
            onMouseEnter={() => setActive(part.name)}
            onFocus={() => setActive(part.name)}
            onBlur={() => setActive(null)}
            className={`text-left rounded-md cursor-default transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 focus-visible:ring-offset-white dark:focus-visible:ring-offset-surface-900 ${
              active && active !== part.name ? 'opacity-50' : ''
            }`}
          >
            <span className="stat-label flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-[2px] ${LOOK[part.name].swatch}`} />
              {part.name}
            </span>
            <span className="flex items-baseline gap-1.5 mt-0.5">
              <span className="stat-value"><CountUp value={part.count} format={withCommas} /></span>
              <span className="stat-note">{part.percent}%</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
