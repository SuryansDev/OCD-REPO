'use client';

import { memo, useId, type CSSProperties } from 'react';
import { buildSmoothSvgPath, type RatingPoint } from '@/lib/profileAnalytics';
import styles from './rating.module.css';
import { SERIES, tierBands, tierColor, type Scale, type SeriesKey } from './scale';

interface SeriesLayerProps {
  series: SeriesKey;
  points: RatingPoint[];
  scale: Scale;
  /** Where the change bars start, and the height they share between up and down. */
  strip: { top: number; height: number };
  barWidth: number;
  maxDelta: number;
  byTier: boolean;
  /** A dot for every round, when there are few enough. */
  dots: boolean;
  shown: boolean;
}

/** Widths and strengths that add up to a soft edge. A blur filter would be redrawn on every frame of a zoom. */
const GLOW = [
  [16, 0.25],
  [11, 0.35],
  [6, 0.6],
] as const;

export function barHeight(delta: number, maxDelta: number, stripHeight: number): number {
  return Math.max(1.5, (Math.abs(delta) / maxDelta) * (stripHeight / 2 - 1));
}

/** One platform's line, fill and change bars. Redrawn only when the scale or the points change. */
export default memo(function SeriesLayer({ series, points, scale, strip, barWidth, maxDelta, byTier, dots, shown }: SeriesLayerProps) {
  const id = useId().replace(/:/g, '');
  const coords = points.map((p) => ({ x: scale.x(p.timestampMs), y: scale.y(p.newRating) }));
  const { line, area } = buildSmoothSvgPath(coords, scale.height);

  // Hard stops at each tier start, softened over a few pixels
  const stops = byTier
    ? tierBands(scale, SERIES[series].tiers)
        .reverse()
        .flatMap((band) => [
          { offset: Math.min(1, (band.top + 3) / scale.height), color: band.color },
          { offset: Math.max(0, (band.top + band.height - 3) / scale.height), color: band.color },
        ])
    : [0, 1].map((offset) => ({ offset, color: `var(--series-${series})` }));

  return (
    <>
      <div className={`absolute inset-x-0 top-0 pointer-events-none ${styles.series}`} data-shown={shown} style={{ height: scale.height }}>
        {byTier && points.length > 1 && (
          <svg className={`absolute inset-0 ${styles.area}`} width={scale.width} height={scale.height} aria-hidden="true">
            <path d={area} fill={`url(#${id})`} />
          </svg>
        )}
        <svg className="absolute inset-0" width={scale.width} height={scale.height} aria-hidden="true">
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={0} y2={scale.height}>
            {stops.map((stop, i) => (
              <stop key={i} offset={stop.offset} style={{ stopColor: stop.color }} />
            ))}
          </linearGradient>
          {points.length > 1 && (
            <g fill="none" stroke={`url(#${id})`} strokeLinecap="round" strokeLinejoin="round">
              {GLOW.map(([width, strength]) => (
                <path key={width} d={line} strokeWidth={width} style={{ opacity: `calc(var(--glow) * ${strength})` }} />
              ))}
              <path d={line} strokeWidth={2} />
            </g>
          )}
          {dots &&
            coords.map((c, i) => (
              <circle
                key={points[i].id}
                cx={c.x}
                cy={c.y}
                r={3.5}
                strokeWidth={2}
                style={{
                  fill: byTier ? tierColor(SERIES[series].tierOf(points[i].newRating)) : `var(--series-${series})`,
                  stroke: 'var(--surface)',
                }}
              />
            ))}
        </svg>
      </div>

      <svg
        className={`absolute inset-x-0 pointer-events-none ${styles.bars}`}
        data-shown={shown}
        style={{ top: strip.top }}
        width={scale.width}
        height={strip.height}
        aria-hidden="true"
      >
        {points.map((point, i) => {
          if (!point.delta || !maxDelta) return null;
          const height = barHeight(point.delta, maxDelta, strip.height);
          const up = point.delta > 0;
          return (
            <rect
              key={point.id}
              x={coords[i].x - barWidth / 2}
              y={up ? strip.height / 2 - 0.5 - height : strip.height / 2 + 0.5}
              width={barWidth}
              height={height}
              rx={Math.min(1.5, barWidth / 3)}
              style={
                {
                  fill: byTier ? `var(--bar-${up ? 'up' : 'down'})` : `var(--series-${series})`,
                  transformOrigin: up ? 'bottom' : 'top',
                  '--at': (i / points.length).toFixed(2),
                } as CSSProperties
              }
            />
          );
        })}
      </svg>
    </>
  );
});
