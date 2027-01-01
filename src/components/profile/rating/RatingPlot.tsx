'use client';

import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { formatShortDateLabel, type RatingPoint } from '@/lib/profileAnalytics';
import { tierProgress } from '../ui/tier';
import SeriesLayer, { barHeight } from './SeriesLayer';
import styles from './rating.module.css';
import {
  SERIES,
  firstClear,
  makeScale,
  ratingTicks,
  realDelta,
  seriesOf,
  signed,
  tierBands,
  tierColor,
  timeTicks,
  viewFor,
  type Box,
  type SeriesKey,
} from './scale';
import { useGlidingView, useSeen, useSize } from './useChartMotion';

interface RatingPlotProps {
  /** Full histories, oldest first. Lines keep their points when the range zooms in. */
  history: Record<SeriesKey, RatingPoint[]>;
  /** The points inside the chosen range. */
  visible: Record<SeriesKey, RatingPoint[]>;
  shown: SeriesKey[];
  /** The rounds that the pointer and the arrow keys can reach, oldest first. */
  rounds: RatingPoint[];
  picked: number | null;
  onPick: (index: number | null) => void;
  compact: boolean;
}

const GUTTER = 38;
const TIME_AXIS = 24;
/** Space between the line and the change bars. */
const STRIP_GAP = 8;
/** Width of a character of an 11px label, a little over so that estimates are safe. */
const CHAR = 6.1;
/** With this many rounds or fewer on each line, every round gets a dot. */
const MAX_DOTS = 24;
/** A tier's name and the space under it, above the line where the tier starts. */
const NAME_ROOM = 15;
const PEAK = { width: 62, height: 14 };

const AXIS_TEXT = 'text-[11px] leading-none tabular-nums whitespace-nowrap';
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(low, n), high);

function describe(point: RatingPoint): string {
  const { tierOf } = SERIES[seriesOf(point)];
  return [
    point.contestName,
    point.platform,
    formatShortDateLabel(point.dateISO),
    `rating ${point.newRating}, ${tierOf(point.newRating).label}`,
    point.delta !== null ? `change ${signed(point.delta)}` : '',
    point.rank ? `rank ${point.rank.toLocaleString()}` : '',
    point.problemsSolved != null
      ? `solved ${point.problemsSolved}${point.totalProblems ? ` of ${point.totalProblems}` : ''}`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
}

export default function RatingPlot({ history, visible, shown, rounds, picked, onPick, compact }: RatingPlotProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(rootRef);
  const seen = useSeen(rootRef);

  const wide = width >= 520;
  const comparing = shown.length > 1;
  const byTier = !comparing;
  const main = shown[0];

  // A first contest has no change to show, so on its own it gets no strip
  const maxDelta = Math.max(0, ...rounds.map((p) => Math.abs(realDelta(p) ?? 0)));
  const stripHeight = maxDelta > 0 ? (wide ? 40 : 32) : 0;
  const plotHeight = Math.max(120, height - TIME_AXIS - (stripHeight && stripHeight + STRIP_GAP));
  const stripTop = plotHeight + STRIP_GAP;
  const bottom = stripHeight ? stripTop + stripHeight : plotHeight;
  const strip = useMemo(() => ({ top: stripTop, height: stripHeight }), [stripTop, stripHeight]);

  const latest = visible[main][visible[main].length - 1];
  const goal = useMemo(() => (byTier ? tierProgress(latest.newRating, main) : null), [byTier, latest, main]);
  const target = useMemo(
    () => viewFor(shown.flatMap((s) => visible[s]), comparing ? 20 : 0, goal?.to),
    [shown, visible, comparing, goal]
  );
  const view = useGlidingView(target);
  const scale = useMemo(
    () => makeScale(view, Math.max(1, width - GUTTER - view.right), plotHeight),
    [view, width, plotHeight]
  );

  const peak = useMemo(() => {
    if (!byTier || visible[main].length < 2) return null;
    return visible[main].reduce((best, p) => (p.newRating >= best.newRating ? p : best));
  }, [byTier, visible, main]);

  // Labels take the first spot that is clear of the line. Worked out for where the view
  // is going, so they don't jump about while it glides there.
  const labels = useMemo(() => {
    const names = new Map<string, Box>();
    if (!byTier || width === 0) return { names, peak: null };
    const end = makeScale(target, Math.max(1, width - GUTTER - target.right), plotHeight);
    const line = history[main].map((p) => ({ x: end.x(p.timestampMs), y: end.y(p.newRating) }));

    tierBands(end, SERIES[main].tiers).forEach((band) => {
      if (band.height < NAME_ROOM) return;
      const text = band.label + (band.from === goal?.to ? ` ${goal.toGo} to go` : '');
      const boxWidth = text.length * CHAR + 4;
      const last = end.width - boxWidth;
      const box = (left: number): Box => ({ left, top: band.top + band.height - NAME_ROOM, width: boxWidth, height: 11 });
      const boxes = [1, 0, 0.8, 0.2, 0.6, 0.4].map((at) => box(last * at));
      names.set(band.label, firstClear(boxes, line, []) ?? boxes[0]);
    });
    if (!peak) return { names, peak: null };

    const x = end.x(peak.timestampMs);
    const y = end.y(peak.newRating);
    const spots = [
      [-PEAK.width / 2, -26],
      [-PEAK.width - 8, -19],
      [8, -19],
      [-PEAK.width - 14, -7],
      [14, -7],
      [-PEAK.width / 2, 13],
      [-PEAK.width - 6, 10],
    ].map(([dx, dy]) => ({ ...PEAK, left: clamp(x + dx, 0, end.width - PEAK.width), top: Math.max(0, y + dy) }));
    const thresholds = SERIES[main].tiers.map(({ from }) => ({ left: 0, width: end.width, top: end.y(from), height: 1 }));
    const box = firstClear(spots, line, [...Array.from(names.values()), ...thresholds], 3);
    // With no room the dot stays bare: the summary has the number
    return { names, peak: box ? { dx: box.left - x, dy: box.top - y } : null };
  }, [byTier, width, plotHeight, target, history, main, goal, peak]);

  // A tapped round stays until the next tap somewhere else
  useEffect(() => {
    if (picked === null) return;
    const close = (e: PointerEvent) => {
      if (!plotRef.current?.contains(e.target as Node)) onPick(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [picked, onPick]);

  const pickNearest = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best = 0;
    let bestDistance = Infinity;
    rounds.forEach((point, i) => {
      const dx = scale.x(point.timestampMs) - px;
      const dy = comparing ? (scale.y(point.newRating) - py) * 0.5 : 0;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) [best, bestDistance] = [i, distance];
    });
    onPick(best);
  };

  const handleKey = (e: KeyboardEvent) => {
    const last = rounds.length - 1;
    const now = picked ?? last;
    const next = {
      ArrowLeft: Math.max(0, now - 1),
      ArrowDown: Math.max(0, now - 1),
      ArrowRight: Math.min(last, now + 1),
      ArrowUp: Math.min(last, now + 1),
      Home: 0,
      End: last,
      Escape: null,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onPick(next);
  };

  const colorOf = (point: RatingPoint) => {
    const s = seriesOf(point);
    return byTier ? tierColor(SERIES[s].tierOf(point.newRating)) : `var(--series-${s})`;
  };
  const at = (point: RatingPoint) => ({ x: scale.x(point.timestampMs), y: scale.y(point.newRating) });

  const inspected = picked === null ? null : rounds[picked];
  const spot = inspected && at(inspected);
  const change = inspected && realDelta(inspected);
  // When comparing, where the other platform stood at that moment
  const other =
    inspected && comparing
      ? visible[seriesOf(inspected) === 'cf' ? 'lc' : 'cf'].filter((p) => p.timestampMs <= inspected.timestampMs).pop()
      : undefined;
  const bands = byTier ? tierBands(scale, SERIES[main].tiers) : [];
  const litTier = byTier ? SERIES[main].tierOf((inspected ?? latest).newRating).label : null;
  const ticks = ratingTicks(scale, byTier ? SERIES[main].tiers : null);

  const dots = shown.every((s) => visible[s].length > 1 && visible[s].length <= MAX_DOTS);
  const barWidth = useMemo(() => {
    const xs = rounds.map((p) => scale.x(p.timestampMs));
    const gaps = xs.slice(1).map((x, i) => x - xs[i]).sort((a, b) => a - b);
    return clamp((gaps[Math.floor(gaps.length / 2)] ?? 20) * 0.5, 2, 6);
  }, [rounds, scale]);

  // Where the lines end. When comparing, their names stay clear of each other and of the lines.
  const ends = shown.map((s) => {
    const point = visible[s][visible[s].length - 1];
    return { series: s, point, ...at(point) };
  });
  const crowded = ends.length > 1 && Math.abs(ends[0].y - ends[1].y) < 13;
  const nameSpot = (i: number) => {
    const { x, y } = ends[i];
    const box = (left: number, top: number): Box => ({ left, top, width: 16, height: 11 });
    // One column when both lines end near the right edge
    const lastX = Math.max(ends[0].x, ends[1].x);
    const besideX = (lastX - x < 40 ? lastX : x) + 11;
    if (crowded) {
      const isUpper = y === ends[1 - i].y ? i === 0 : y < ends[1 - i].y;
      return box(lastX + 11, (ends[0].y + ends[1].y) / 2 + (isUpper ? -12 : 2));
    }
    const lines = ends.map(({ series }) => history[series].map(at));
    const spots = [box(besideX, y - 5), box(x - 8, y - 22), box(x - 8, y + 12), box(x - 28, y - 1)];
    return spots.find((spot) => lines.every((line) => firstClear([spot], line, []))) ?? spots[0];
  };

  const dateLabel = inspected ? formatShortDateLabel(inspected.dateISO) : '';
  const dateWidth = dateLabel.length * CHAR + 14;
  const dateLeft = spot ? clamp(spot.x - dateWidth / 2, 0, scale.width - dateWidth) : 0;

  return (
    <div
      ref={rootRef}
      className={`relative flex-1 select-none ${compact ? 'min-h-[220px]' : 'min-h-[284px] sm:min-h-[352px]'} ${styles.plot}`}
    >
      {width > 0 && (
        <>
          {/* Rating axis */}
          {ticks.map((tick) => (
            <span
              key={tick.rating}
              className={`absolute left-0 text-right -translate-y-1/2 transition-opacity duration-150 ${AXIS_TEXT} ${
                spot && Math.abs(spot.y - scale.y(tick.rating)) < 16 ? 'opacity-0' : ''
              } ${
                tick.isTier ? 'font-medium text-surface-700 dark:text-surface-200' : 'text-surface-500 dark:text-surface-400'
              }`}
              style={{ width: GUTTER - 10, top: scale.y(tick.rating) }}
            >
              {tick.rating}
            </span>
          ))}
          {stripHeight > 0 &&
            [maxDelta, -maxDelta].map((delta) => (
              <span
                key={delta}
                className={`absolute left-0 text-right text-surface-500 dark:text-surface-400 ${AXIS_TEXT}`}
                style={{ width: GUTTER - 10, top: delta > 0 ? stripTop : bottom - 11 }}
              >
                {signed(delta)}
              </span>
            ))}

          <div
            ref={plotRef}
            role="slider"
            tabIndex={0}
            aria-label="Rating history. Use the left and right arrow keys to move between rounds."
            aria-valuemin={1}
            aria-valuemax={rounds.length}
            aria-valuenow={(picked ?? rounds.length - 1) + 1}
            aria-valuetext={describe(inspected ?? rounds[rounds.length - 1])}
            onPointerDown={pickNearest}
            onPointerMove={pickNearest}
            onPointerLeave={(e) => e.pointerType === 'mouse' && onPick(null)}
            onPointerCancel={() => onPick(null)}
            onKeyDown={handleKey}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && onPick(rounds.length - 1)}
            onBlur={() => onPick(null)}
            className="absolute top-0 cursor-crosshair touch-pan-y rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            style={{ left: GUTTER, width: scale.width, height: bottom }}
          >
            {/* Grid, and where each tier starts */}
            <div key={byTier ? main : 'both'} className={`absolute inset-x-0 top-0 ${styles.fadeIn}`} style={{ height: plotHeight }}>
              {bands.map((band) => (
                <div
                  key={band.label}
                  className="absolute inset-x-0 transition-opacity duration-200"
                  style={{
                    top: band.top,
                    height: band.height,
                    backgroundColor: band.color,
                    // Over most of the plot it would be a grey box, not a highlight
                    opacity: band.label === litTier && band.height < plotHeight * 0.7 ? 'var(--lit)' : 0,
                  }}
                />
              ))}
              {ticks.map((tick) => (
                <div
                  key={tick.rating}
                  className="absolute inset-x-0 h-px"
                  style={
                    tick.isTier
                      ? {
                          top: scale.y(tick.rating),
                          opacity: 0.45,
                          backgroundImage: `repeating-linear-gradient(to right, ${tierColor(SERIES[main].tierOf(tick.rating))} 0 3px, transparent 3px 7px)`,
                        }
                      : { top: scale.y(tick.rating), backgroundColor: 'var(--hairline)' }
                  }
                />
              ))}
              <div className="absolute inset-x-0 bottom-0 h-px" style={{ backgroundColor: 'var(--hairline)' }} />
            </div>
            {stripHeight > 0 && (
              <div className="absolute inset-x-0 h-px -mt-px" style={{ top: stripTop + stripHeight / 2, backgroundColor: 'var(--hairline)' }} />
            )}

            <div className={`absolute inset-0 ${styles.lines} ${styles.marks}`}>
              {(['cf', 'lc'] as const).map(
                (s) =>
                  history[s].length > 0 && (
                    <SeriesLayer
                      key={s}
                      series={s}
                      points={history[s]}
                      scale={scale}
                      strip={strip}
                      barWidth={barWidth}
                      maxDelta={maxDelta}
                      byTier={byTier}
                      dots={dots}
                      shown={seen && shown.includes(s)}
                    />
                  )
              )}
            </div>

            {bands.map((band) => {
              const box = labels.names.get(band.label);
              if (!box) return null;
              const atRight = box.left + box.width >= scale.width - 1;
              return (
                <span
                  key={`${main}-${band.label}-${Math.round(box.left)}`}
                  className={`absolute flex gap-1.5 font-medium ${atRight ? 'justify-end' : ''} ${AXIS_TEXT} ${styles.fadeIn}`}
                  style={{ left: box.left, width: box.width, top: band.top + band.height - NAME_ROOM, color: band.color }}
                >
                  {band.from === goal?.to && (
                    <span className="text-surface-500 dark:text-surface-400 font-normal">{goal.toGo} to go</span>
                  )}
                  {band.label}
                </span>
              );
            })}

            {/* Peak and latest round */}
            {seen && peak && (
              <div
                key={`peak-${main}`}
                className={`${styles.arrive} ${styles.marks}`}
                style={{ transformOrigin: `${at(peak).x}px ${at(peak).y}px` }}
              >
                {peak !== latest && (
                  <span
                    className="absolute w-[9px] h-[9px] -ml-[4.5px] -mt-[4.5px] rounded-full border-2"
                    style={{ left: at(peak).x, top: at(peak).y, borderColor: colorOf(peak), backgroundColor: 'var(--surface)' }}
                  />
                )}
                {labels.peak && (
                  <span
                    className="absolute text-center text-xs leading-[14px] whitespace-nowrap tabular-nums text-surface-500 dark:text-surface-400"
                    style={{ ...PEAK, left: at(peak).x + labels.peak.dx, top: at(peak).y + labels.peak.dy }}
                  >
                    Peak <span className="font-semibold text-surface-900 dark:text-white">{peak.newRating}</span>
                  </span>
                )}
              </div>
            )}
            {seen &&
              ends.map(({ series, point, x, y }, i) => (
                <div key={`${series}-${comparing}`} className={`${styles.arrive} ${styles.marks}`} style={{ transformOrigin: `${x}px ${y}px` }}>
                  {rounds.length === 1 && (
                    <span className="absolute left-0 h-px opacity-50" style={{ top: y, width: x, backgroundColor: colorOf(point) }} />
                  )}
                  <span className={`absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full ${styles.pulse}`} style={{ left: x, top: y, backgroundColor: colorOf(point) }} />
                  <span
                    className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full"
                    style={{ left: x, top: y, backgroundColor: colorOf(point), boxShadow: '0 0 0 2px var(--surface)' }}
                  />
                  {comparing && (
                    <span
                      className={`absolute font-semibold text-surface-700 dark:text-surface-200 ${AXIS_TEXT}`}
                      style={nameSpot(i)}
                    >
                      {SERIES[series].short}
                    </span>
                  )}
                </div>
              ))}

            {/* Round being inspected. What came after it steps back. */}
            {inspected && spot && (
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div
                  className={`absolute inset-0 opacity-60 ${styles.snap}`}
                  style={{ transform: `translateX(${spot.x}px)`, backgroundColor: 'var(--surface)' }}
                />
                <div
                  className={`absolute left-0 top-0 h-px w-full bg-surface-300 dark:bg-surface-700 ${styles.snap}`}
                  style={{ transform: `translate(${spot.x - scale.width}px, ${spot.y}px)` }}
                />
                <div
                  className={`absolute -left-px top-0 w-px h-full bg-surface-400 dark:bg-surface-500 ${styles.snap}`}
                  style={{ transform: `translateX(${spot.x + 0.5}px)` }}
                />
              </div>
            )}
            {other && (
              <span
                className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full pointer-events-none"
                style={{ left: at(other).x, top: at(other).y, backgroundColor: colorOf(other), boxShadow: '0 0 0 2px var(--surface)' }}
              />
            )}
            {inspected && spot && (
              <span
                className={`absolute -left-[5px] -top-[5px] w-2.5 h-2.5 rounded-full pointer-events-none ${styles.snap} ${styles.marks}`}
                style={{
                  transform: `translate(${spot.x}px, ${spot.y}px)`,
                  backgroundColor: colorOf(inspected),
                  boxShadow: `0 0 0 2px var(--surface), 0 0 0 7px color-mix(in srgb, ${colorOf(inspected)} 22%, transparent)`,
                }}
              />
            )}
            {inspected && spot && !!change && (
              <span
                className={`absolute rounded-[1.5px] pointer-events-none ${styles.marks}`}
                style={{
                  left: spot.x - barWidth / 2 - 1,
                  width: barWidth + 2,
                  height: barHeight(change, maxDelta, stripHeight),
                  [change > 0 ? 'bottom' : 'top']:
                    (change > 0 ? 0 : stripTop) + stripHeight / 2 + 0.5,
                  backgroundColor: byTier ? `var(--delta-${change > 0 ? 'up' : 'down'})` : colorOf(inspected),
                }}
              />
            )}
          </div>

          {/* Time axis */}
          {timeTicks(view, scale.width).map((tick) => {
            const labelWidth = tick.label.length * 6.5;
            const left = clamp(scale.x(tick.timestampMs) - labelWidth / 2, 0, scale.width - labelWidth);
            const covered = spot && left < dateLeft + dateWidth + 4 && dateLeft < left + labelWidth + 4;
            return (
              <span
                key={tick.timestampMs}
                className={`absolute text-center text-surface-500 dark:text-surface-400 transition-opacity duration-150 ${AXIS_TEXT} ${
                  covered ? 'opacity-0' : ''
                }`}
                style={{ left: GUTTER + left, width: labelWidth, top: bottom + 11 }}
              >
                {tick.label}
              </span>
            );
          })}

          {/* The inspected round, read off both axes */}
          {inspected && spot && (
            <div aria-hidden="true" className={`pointer-events-none font-medium ${AXIS_TEXT}`}>
              <span
                className={`absolute left-0 top-0 flex items-center justify-center h-[18px] -mt-[9px] rounded bg-surface-800 dark:bg-surface-700 text-white ${styles.snap}`}
                style={{
                  width: GUTTER - 5,
                  transform: `translateY(${spot.y}px)`,
                  ...(byTier && { backgroundColor: colorOf(inspected), color: 'var(--surface)' }),
                }}
              >
                {inspected.newRating}
              </span>
              <span
                className={`absolute left-0 flex items-center justify-center h-[18px] rounded bg-surface-800 dark:bg-surface-700 text-white ${styles.snap}`}
                style={{
                  width: dateWidth,
                  top: bottom + 6,
                  transform: `translateX(${GUTTER + dateLeft}px)`,
                }}
              >
                {dateLabel}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
