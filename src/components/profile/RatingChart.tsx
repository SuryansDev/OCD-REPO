'use client';

import React, { useCallback, useMemo, useState, useRef } from 'react';
import {
  buildSmoothSvgPath,
  computeRatingSeriesStats,
  formatShortDateLabel,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
  type RatingPoint,
} from '@/lib/profileAnalytics';
import { getCFRatingTier, getLCRatingTier } from '@/lib/ratingColors';
import PlatformLogo from '@/components/PlatformLogo';
import { TrendingUp, TrendingDown, ArrowUpRight, Sparkles } from 'lucide-react';

interface RatingChartProps {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
  canEdit?: boolean;
  onJumpToSettings?: () => void;
  compact?: boolean;
}

type ChartSeriesMode = 'cf' | 'lc' | 'both';
type TimeRange = '6m' | '1y' | 'all';

function filterByRange(points: RatingPoint[], range: TimeRange): RatingPoint[] {
  if (range === 'all' || points.length === 0) return points;
  const days = range === '6m' ? 183 : 365;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const filtered = points.filter((p) => p.timestampMs >= cutoff);
  return filtered.length > 0 ? filtered : points;
}

export default function RatingChart({
  codeforces,
  leetcode,
  canEdit = false,
  onJumpToSettings,
  compact = false,
}: RatingChartProps) {
  const cfHistory = useMemo(
    () => [...(codeforces.ratingHistory || [])].sort((a, b) => a.timestampMs - b.timestampMs),
    [codeforces.ratingHistory]
  );
  const lcHistory = useMemo(
    () => [...(leetcode.ratingHistory || [])].sort((a, b) => a.timestampMs - b.timestampMs),
    [leetcode.ratingHistory]
  );

  const hasCF = cfHistory.length > 0;
  const hasLC = lcHistory.length > 0;
  const hasBoth = hasCF && hasLC;

  const [mode, setMode] = useState<ChartSeriesMode>(() => {
    if (hasCF) return 'cf';
    if (hasLC) return 'lc';
    return 'cf';
  });
  const [range, setRange] = useState<TimeRange>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSeries, setHoveredSeries] = useState<'cf' | 'lc'>('cf');
  const plotRef = useRef<HTMLDivElement | null>(null);

  const effectiveMode: ChartSeriesMode =
    mode === 'both' && !hasBoth
      ? hasCF
        ? 'cf'
        : hasLC
          ? 'lc'
          : 'cf'
      : mode === 'cf' && !hasCF && hasLC
        ? 'lc'
        : mode === 'lc' && !hasLC && hasCF
          ? 'cf'
          : mode;

  const filteredCF = useMemo(() => filterByRange(cfHistory, range), [cfHistory, range]);
  const filteredLC = useMemo(() => filterByRange(lcHistory, range), [lcHistory, range]);

  const activePoints = effectiveMode === 'lc' ? filteredLC : filteredCF;
  const activeStats = useMemo(
    () => computeRatingSeriesStats(effectiveMode === 'both' ? filteredCF : activePoints),
    [effectiveMode, filteredCF, activePoints]
  );
  const lcStats = useMemo(() => computeRatingSeriesStats(filteredLC), [filteredLC]);

  const allVisiblePoints = useMemo(() => {
    if (effectiveMode === 'both') return [...filteredCF, ...filteredLC];
    return activePoints;
  }, [effectiveMode, filteredCF, filteredLC, activePoints]);

  const rangeFilterUsedFallback = useMemo(() => {
    if (range === 'all') return false;
    const cutoff = Date.now() - (range === '6m' ? 183 : 365) * 86400000;
    const source = effectiveMode === 'lc' ? lcHistory : cfHistory;
    return source.length > 0 && !source.some((p) => p.timestampMs >= cutoff);
  }, [range, effectiveMode, cfHistory, lcHistory]);

  const { minY, maxY, yTicks, minTs, maxTs } = useMemo(() => {
    if (allVisiblePoints.length === 0) {
      return { minY: 1200, maxY: 1800, yTicks: [1200, 1400, 1600, 1800], minTs: 0, maxTs: 1 };
    }
    let rawMin = Math.min(...allVisiblePoints.map((p) => p.newRating));
    let rawMax = Math.max(...allVisiblePoints.map((p) => p.newRating));
    if (rawMin === rawMax) {
      rawMin -= 100;
      rawMax += 100;
    }
    const spanRaw = rawMax - rawMin;
    const pad = Math.max(50, Math.round(spanRaw * 0.14));
    const lo = Math.max(0, Math.floor((rawMin - pad) / 100) * 100);
    const hi = Math.ceil((rawMax + pad) / 100) * 100;
    const span = hi - lo;
    const step = span <= 400 ? 100 : span <= 900 ? 200 : span <= 1600 ? 300 : 400;
    const ticks: number[] = [];
    for (let y = lo; y <= hi; y += step) {
      ticks.push(y);
    }
    if (ticks[ticks.length - 1] < hi) ticks.push(hi);

    const tMin = Math.min(...allVisiblePoints.map((p) => p.timestampMs));
    const tMax = Math.max(...allVisiblePoints.map((p) => p.timestampMs));

    return {
      minY: ticks[0],
      maxY: ticks[ticks.length - 1],
      yTicks: ticks,
      minTs: tMin,
      maxTs: tMax,
    };
  }, [allVisiblePoints]);

  const toXPct = useCallback((pt: RatingPoint, idx: number, total: number): number => {
    if (maxTs > minTs) {
      return 2.5 + ((pt.timestampMs - minTs) / (maxTs - minTs)) * 95;
    }
    if (total <= 1) return 50;
    return 2.5 + (idx / (total - 1)) * 95;
  }, [minTs, maxTs]);

  const toYPct = useCallback((rating: number): number => {
    if (maxY === minY) return 50;
    return 8 + (1 - (rating - minY) / (maxY - minY)) * 84;
  }, [minY, maxY]);

  const cfCoords = useMemo(
    () =>
      filteredCF.map((pt, idx) => ({
        x: toXPct(pt, idx, filteredCF.length) * 10,
        y: toYPct(pt.newRating) * 10,
        xPct: toXPct(pt, idx, filteredCF.length),
        yPct: toYPct(pt.newRating),
      })),
    [filteredCF, toXPct, toYPct]
  );

  const lcCoords = useMemo(
    () =>
      filteredLC.map((pt, idx) => ({
        x: toXPct(pt, idx, filteredLC.length) * 10,
        y: toYPct(pt.newRating) * 10,
        xPct: toXPct(pt, idx, filteredLC.length),
        yPct: toYPct(pt.newRating),
      })),
    [filteredLC, toXPct, toYPct]
  );

  const cfPath = useMemo(() => buildSmoothSvgPath(cfCoords, 1000), [cfCoords]);
  const lcPath = useMemo(() => buildSmoothSvgPath(lcCoords, 1000), [lcCoords]);

  const peakIdx = useMemo(() => {
    if (activePoints.length === 0) return -1;
    let best = 0;
    for (let i = 1; i < activePoints.length; i++) {
      if (activePoints[i].newRating >= activePoints[best].newRating) best = i;
    }
    return best;
  }, [activePoints]);

  const xLabels = useMemo(() => {
    if (allVisiblePoints.length === 0) return [];
    const sorted = [...allVisiblePoints].sort((a, b) => a.timestampMs - b.timestampMs);
    const idxs =
      sorted.length === 1 || maxTs === minTs
        ? [0]
        : sorted.length === 2
          ? [0, 1]
          : [0, Math.floor((sorted.length - 1) / 2), sorted.length - 1];
    return idxs.map((idx, pos) => {
      const pt = sorted[idx];
      const label = new Date(pt.timestampMs).toLocaleDateString('en-US', {
        month: 'short',
        year: '2-digit',
        timeZone: 'Asia/Kolkata',
      });
      const pct = toXPct(pt, idx, sorted.length);
      return { label, pct, pos, total: idxs.length };
    });
  }, [allVisiblePoints, minTs, maxTs, toXPct]);

  const handlePointerMove = (clientX: number, clientY: number) => {
    const el = plotRef.current;
    if (!el || allVisiblePoints.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((clientY - rect.top) / rect.height) * 100;

    if (effectiveMode === 'both') {
      let bestDist = Infinity;
      let bestSeries: 'cf' | 'lc' = 'cf';
      let bestIdx = 0;
      cfCoords.forEach((c, idx) => {
        const dx = c.xPct - xPct;
        const dy = (c.yPct - yPct) * 0.65;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          bestSeries = 'cf';
          bestIdx = idx;
        }
      });
      lcCoords.forEach((c, idx) => {
        const dx = c.xPct - xPct;
        const dy = (c.yPct - yPct) * 0.65;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          bestSeries = 'lc';
          bestIdx = idx;
        }
      });
      setHoveredSeries(bestSeries);
      setHoveredIdx(bestIdx);
      return;
    }

    const coords = effectiveMode === 'lc' ? lcCoords : cfCoords;
    let bestIdx = 0;
    let minDist = Infinity;
    coords.forEach((c, idx) => {
      const dist = Math.abs(c.xPct - xPct);
      if (dist < minDist) {
        minDist = dist;
        bestIdx = idx;
      }
    });
    setHoveredSeries(effectiveMode === 'lc' ? 'lc' : 'cf');
    setHoveredIdx(bestIdx);
  };

  const activeCoords = effectiveMode === 'lc' ? lcCoords : cfCoords;
  const hoveredCoords =
    effectiveMode === 'both'
      ? hoveredSeries === 'lc'
        ? lcCoords
        : cfCoords
      : activeCoords;
  const hoveredList =
    effectiveMode === 'both'
      ? hoveredSeries === 'lc'
        ? filteredLC
        : filteredCF
      : activePoints;

  const hoveredPoint = hoveredIdx !== null && hoveredList[hoveredIdx] ? hoveredList[hoveredIdx] : null;
  const hoveredCoord = hoveredIdx !== null && hoveredCoords[hoveredIdx] ? hoveredCoords[hoveredIdx] : null;

  const activeTier =
    effectiveMode === 'lc'
      ? getLCRatingTier(activeStats.currentRating)
      : getCFRatingTier(activeStats.currentRating);
  const hoveredTier = hoveredPoint
    ? hoveredPoint.platform === 'Codeforces'
      ? getCFRatingTier(hoveredPoint.newRating)
      : getLCRatingTier(hoveredPoint.newRating)
    : null;

  const singleAccentHex = effectiveMode === 'lc' ? '#f59e0b' : '#3b82f6';

  return (
    <div className="card p-5 sm:p-6 animate-fade-in">
      {/* Clean Top Header with Inline Hero Stats */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-surface-500 dark:text-surface-400">
            <TrendingUp className="w-4 h-4 text-brand-500" />
            <span>Rating Progression</span>
          </div>

          {effectiveMode === 'both' ? (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5">
              <div className="flex items-baseline gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500 self-center" />
                <span className="text-xl sm:text-2xl font-black text-surface-900 dark:text-surface-100 tabular-nums">
                  {activeStats.currentRating ?? '—'}
                </span>
                <span className="text-xs font-semibold text-surface-500 dark:text-surface-400">
                  CF · Peak {activeStats.peakRating ?? '—'}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500 self-center" />
                <span className="text-xl sm:text-2xl font-black text-surface-900 dark:text-surface-100 tabular-nums">
                  {lcStats.currentRating ?? '—'}
                </span>
                <span className="text-xs font-semibold text-surface-500 dark:text-surface-400">
                  LC · Peak {lcStats.peakRating ?? '—'}
                </span>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span
                  className={`text-2xl sm:text-3xl font-black tracking-tight tabular-nums ${
                    activeStats.currentRating ? activeTier.colorClass : 'text-surface-900 dark:text-surface-100'
                  }`}
                >
                  {activeStats.currentRating ?? 'Unrated'}
                </span>
                {activeStats.currentRating && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-100 dark:bg-surface-850 text-surface-700 dark:text-surface-300 border border-surface-200/80 dark:border-surface-800">
                    {activeTier.label}
                  </span>
                )}
                {activeStats.lastDelta !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-xs font-bold tabular-nums px-2 py-0.5 rounded-full ${
                      activeStats.lastDelta >= 0
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {activeStats.lastDelta >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {activeStats.lastDelta >= 0 ? `+${activeStats.lastDelta}` : activeStats.lastDelta} last round
                  </span>
                )}
              </div>

              {(hasCF || hasLC) && (
                <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                  <span>
                    Peak <strong className="text-surface-800 dark:text-surface-200">{activeStats.peakRating ?? '—'}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Best Rank{' '}
                    <strong className="text-surface-800 dark:text-surface-200">
                      {activeStats.bestRank ? `#${activeStats.bestRank.toLocaleString()}` : '—'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Best Surge{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {activeStats.bestGain !== null
                        ? activeStats.bestGain >= 0
                          ? `+${activeStats.bestGain}`
                          : activeStats.bestGain
                        : '—'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>{activeStats.count} rounds</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Platform Switcher + Range Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start">
          <div className="inline-flex items-center p-1 rounded-xl bg-surface-100/90 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('cf');
                setHoveredIdx(null);
              }}
              disabled={!hasCF && hasLC}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                effectiveMode === 'cf'
                  ? 'bg-white dark:bg-surface-800 text-blue-600 dark:text-blue-400 shadow-xs border border-surface-200/70 dark:border-surface-700'
                  : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
              }`}
            >
              <PlatformLogo platform="Codeforces" className="w-3.5 h-3.5" />
              <span>CF</span>
              {hasCF && <span className="opacity-60 tabular-nums">({cfHistory.length})</span>}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('lc');
                setHoveredIdx(null);
              }}
              disabled={!hasLC && hasCF}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                effectiveMode === 'lc'
                  ? 'bg-white dark:bg-surface-800 text-amber-600 dark:text-amber-400 shadow-xs border border-surface-200/70 dark:border-surface-700'
                  : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
              }`}
            >
              <PlatformLogo platform="LeetCode" className="w-3.5 h-3.5" />
              <span>LC</span>
              {hasLC && <span className="opacity-60 tabular-nums">({lcHistory.length})</span>}
            </button>
            {hasBoth && (
              <button
                type="button"
                onClick={() => {
                  setMode('both');
                  setHoveredIdx(null);
                }}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  effectiveMode === 'both'
                    ? 'bg-white dark:bg-surface-800 text-brand-600 dark:text-brand-300 shadow-xs border border-surface-200/70 dark:border-surface-700'
                    : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
                }`}
              >
                Compare
              </button>
            )}
          </div>

          {(hasCF || hasLC) && (
            <div className="inline-flex items-center p-1 rounded-xl bg-surface-100/90 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 text-[11px] font-bold">
              {(['6m', '1y', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRange(r);
                    setHoveredIdx(null);
                  }}
                  className={`px-2 py-1 rounded-lg uppercase transition-all cursor-pointer ${
                    range === r
                      ? 'bg-white dark:bg-surface-800 text-surface-900 dark:text-surface-100 shadow-xs'
                      : 'text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {!hasCF && !hasLC ? (
        <div className="rounded-2xl border border-dashed border-surface-200 dark:border-surface-800 bg-surface-50/50 dark:bg-surface-850/40 py-10 px-6 text-center">
          <Sparkles className="w-8 h-8 text-surface-300 dark:text-surface-600 mx-auto mb-2.5" />
          <p className="text-sm font-bold text-surface-800 dark:text-surface-200">
            No rated contest history available yet
          </p>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 max-w-md mx-auto leading-relaxed">
            {!codeforces.connected && !leetcode.connected
              ? 'Link a Codeforces or LeetCode handle in Personal Info to plot your contest rating curve.'
              : 'Participate in rated Codeforces or LeetCode rounds (with a public LeetCode profile) to see your rating progression here.'}
          </p>
          {canEdit && onJumpToSettings && (
            <button
              type="button"
              onClick={onJumpToSettings}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition-colors cursor-pointer"
            >
              Configure Handles <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <>
          {rangeFilterUsedFallback && (
            <p className="text-[11px] text-surface-500 dark:text-surface-400 mb-2">
              No contests fell in that timeframe — showing full rating history.
            </p>
          )}

          {/* Crisp Hybrid HTML + Non-Scaling-Stroke SVG Plot */}
          <div className="rounded-2xl border border-surface-200/80 dark:border-surface-800/90 bg-gradient-to-b from-surface-50/60 to-white dark:from-surface-950/70 dark:to-surface-900/50 pt-4 pb-3 px-3 sm:px-4">
            <div className="flex items-stretch">
              {/* Crisp HTML Y-Axis Labels */}
              <div
                className={`relative w-10 sm:w-11 shrink-0 select-none ${
                  compact ? 'h-[200px] sm:h-[220px]' : 'h-[220px] sm:h-[260px]'
                }`}
              >
                {yTicks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute right-2 -translate-y-1/2 text-[11px] font-mono text-surface-400 dark:text-surface-500 tabular-nums"
                    style={{ top: `${toYPct(tick)}%` }}
                  >
                    {tick}
                  </span>
                ))}
              </div>

              {/* Plot Area */}
              <div
                ref={plotRef}
                onMouseMove={(e) => handlePointerMove(e.clientX, e.clientY)}
                onMouseLeave={() => setHoveredIdx(null)}
                onTouchMove={(e) => {
                  if (e.touches[0]) {
                    handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
                  }
                }}
                onTouchEnd={() => setHoveredIdx(null)}
                className={`relative flex-1 min-w-0 select-none touch-pan-y ${
                  compact ? 'h-[200px] sm:h-[220px]' : 'h-[220px] sm:h-[260px]'
                }`}
              >
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full overflow-visible"
                  role="img"
                  aria-label="Contest rating progression chart"
                >
                  <defs>
                    <linearGradient id="cf-smooth-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.22} />
                      <stop offset="85%" stopColor="#3b82f6" stopOpacity={0.02} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="lc-smooth-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.22} />
                      <stop offset="85%" stopColor="#f59e0b" stopOpacity={0.02} />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  {/* Hairline Horizontal Gridlines */}
                  {yTicks.map((tick) => {
                    const y = toYPct(tick) * 10;
                    return (
                      <line
                        key={tick}
                        x1={0}
                        y1={y}
                        x2={1000}
                        y2={y}
                        stroke="currentColor"
                        className="text-surface-200/80 dark:text-surface-800/90"
                        strokeDasharray="4 5"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}

                  {/* Area Gradient Fills (Single Mode) */}
                  {effectiveMode === 'cf' && cfPath.area && (
                    <path d={cfPath.area} fill="url(#cf-smooth-grad)" />
                  )}
                  {effectiveMode === 'lc' && lcPath.area && (
                    <path d={lcPath.area} fill="url(#lc-smooth-grad)" />
                  )}

                  {/* Smooth Monotone Spline Curves */}
                  {(effectiveMode === 'cf' || effectiveMode === 'both') &&
                    filteredCF.length > 1 &&
                    cfPath.line && (
                      <path
                        d={cfPath.line}
                        fill="none"
                        stroke="#3b82f6"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  {(effectiveMode === 'lc' || effectiveMode === 'both') &&
                    filteredLC.length > 1 &&
                    lcPath.line && (
                      <path
                        d={lcPath.line}
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                </svg>

                {/* Crisp HTML Circular Point Markers (Never Stretch!) */}
                {effectiveMode !== 'both' &&
                  activeCoords.map((c, idx) => {
                    const isPeak = idx === peakIdx;
                    const isLatest = idx === activeCoords.length - 1;
                    const isHovered = hoveredIdx === idx;
                    const showStaticDot = activeCoords.length <= 16 || isPeak || isLatest;
                    if (!showStaticDot || isHovered) return null;

                    return (
                      <div
                        key={activePoints[idx].id}
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                      >
                        {isPeak && activeCoords.length > 1 && (
                          <span
                            className="absolute inset-0 -m-1.5 rounded-full border-2 border-emerald-500/70 dark:border-emerald-400/70"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`block rounded-full ring-2 ring-white dark:ring-surface-900 ${
                            isLatest ? 'w-2.5 h-2.5' : 'w-2 h-2'
                          }`}
                          style={{ backgroundColor: singleAccentHex }}
                        />
                      </div>
                    );
                  })}

                {/* In Compare Mode, show endpoint markers cleanly */}
                {effectiveMode === 'both' && (
                  <>
                    {cfCoords.length > 0 && (
                      <div
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-blue-500 ring-2 ring-white dark:ring-surface-900"
                        style={{
                          left: `${cfCoords[cfCoords.length - 1].xPct}%`,
                          top: `${cfCoords[cfCoords.length - 1].yPct}%`,
                        }}
                      />
                    )}
                    {lcCoords.length > 0 && (
                      <div
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-surface-900"
                        style={{
                          left: `${lcCoords[lcCoords.length - 1].xPct}%`,
                          top: `${lcCoords[lcCoords.length - 1].yPct}%`,
                        }}
                      />
                    )}
                  </>
                )}

                {/* Hover Crosshair + Glowing Point + Floating Tooltip */}
                {hoveredPoint && hoveredCoord && (
                  <>
                    <div
                      className="pointer-events-none absolute top-2 bottom-2 w-px border-l border-dashed border-surface-400/80 dark:border-surface-500/80"
                      style={{ left: `${hoveredCoord.xPct}%` }}
                    />
                    <div
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10"
                      style={{ left: `${hoveredCoord.xPct}%`, top: `${hoveredCoord.yPct}%` }}
                    >
                      <span
                        className="block w-5 h-5 rounded-full opacity-25 -m-1.5"
                        style={{
                          backgroundColor:
                            hoveredPoint.platform === 'LeetCode' ? '#f59e0b' : '#3b82f6',
                        }}
                      />
                      <span
                        className="block w-3 h-3 rounded-full ring-2 ring-white dark:ring-surface-900 shadow-sm absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
                        style={{
                          backgroundColor:
                            hoveredPoint.platform === 'LeetCode' ? '#f59e0b' : '#3b82f6',
                        }}
                      />
                    </div>

                    <div
                      className="pointer-events-none absolute top-2 z-20 w-56 rounded-xl bg-white/95 dark:bg-surface-900/95 backdrop-blur-md border border-surface-200 dark:border-surface-700 shadow-xl px-3.5 py-2.5 text-xs"
                      style={{
                        left:
                          hoveredCoord.xPct > 58
                            ? undefined
                            : `min(calc(${hoveredCoord.xPct}% + 12px), calc(100% - 230px))`,
                        right:
                          hoveredCoord.xPct > 58
                            ? `min(calc(${100 - hoveredCoord.xPct}% + 12px), calc(100% - 230px))`
                            : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                            hoveredPoint.platform === 'LeetCode'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                          }`}
                        >
                          {hoveredPoint.platform}
                        </span>
                        <span className="text-[11px] text-surface-500 dark:text-surface-400">
                          {formatShortDateLabel(hoveredPoint.dateISO)}
                        </span>
                      </div>
                      <p className="font-bold text-surface-900 dark:text-surface-100 leading-snug line-clamp-2">
                        {hoveredPoint.contestName}
                      </p>
                      <div className="mt-2 pt-2 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            className={`text-base font-black tabular-nums ${
                              hoveredTier?.colorClass || ''
                            }`}
                          >
                            {hoveredPoint.newRating}
                          </span>
                          <span className="text-[10px] font-medium text-surface-500 dark:text-surface-400">
                            {hoveredTier?.label}
                          </span>
                        </div>
                        {hoveredPoint.delta !== null && (
                          <span
                            className={`inline-flex items-center gap-0.5 font-bold tabular-nums ${
                              hoveredPoint.delta >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {hoveredPoint.delta >= 0 ? `+${hoveredPoint.delta}` : hoveredPoint.delta}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-surface-500 dark:text-surface-400 tabular-nums">
                        <span>
                          Rank {hoveredPoint.rank ? `#${hoveredPoint.rank.toLocaleString()}` : '—'}
                        </span>
                        {hoveredPoint.problemsSolved !== undefined &&
                          hoveredPoint.problemsSolved !== null && (
                            <span>
                              Solved {hoveredPoint.problemsSolved}
                              {hoveredPoint.totalProblems ? `/${hoveredPoint.totalProblems}` : ''}
                            </span>
                          )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Crisp HTML X-Axis Date Labels */}
            <div className="flex items-center mt-1">
              <div className="w-10 sm:w-11 shrink-0" />
              <div className="relative flex-1 h-5">
                {xLabels.map((lbl) => (
                  <span
                    key={`${lbl.label}-${lbl.pos}`}
                    className={`absolute top-0.5 text-[11px] font-medium text-surface-400 dark:text-surface-500 whitespace-nowrap ${
                      lbl.total === 1
                        ? '-translate-x-1/2'
                        : lbl.pos === 0
                          ? ''
                          : lbl.pos === lbl.total - 1
                            ? '-translate-x-full'
                            : '-translate-x-1/2'
                    }`}
                    style={{ left: `${lbl.pct}%` }}
                  >
                    {lbl.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Subtle Legend Footer */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-surface-500 dark:text-surface-400">
            <div className="flex items-center gap-4">
              {(effectiveMode === 'cf' || effectiveMode === 'both') && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  Codeforces
                </span>
              )}
              {(effectiveMode === 'lc' || effectiveMode === 'both') && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  LeetCode
                </span>
              )}
              {effectiveMode !== 'both' && activeCoords.length > 1 && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full border-2 border-emerald-500" />
                  Peak
                </span>
              )}
            </div>
            <span>Hover or drag across curve to inspect rounds</span>
          </div>
        </>
      )}
    </div>
  );
}
