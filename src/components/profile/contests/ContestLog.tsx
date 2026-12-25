'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import InView from '@/components/motion/InView';
import SegmentedControl from '@/components/motion/SegmentedControl';
import PlatformLogo from '@/components/PlatformLogo';
import { formatShortDateLabel, type RatingPoint } from '@/lib/profileAnalytics';
import { signed } from '../rating/scale';
import { deltaColor, rankText, ratingColor, solvedText } from './format';
import styles from './contests.module.css';

const PAGE_SIZE = 8;

type PlatformFilter = 'all' | RatingPoint['platform'];

function ContestName({ contest, className = '' }: { contest: RatingPoint; className?: string }) {
  const { contestName, contestUrl } = contest;
  if (!contestUrl) return <span title={contestName} className={className}>{contestName}</span>;
  return (
    <a
      href={contestUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={contestName}
      className={`rounded hover:text-brand-600 dark:hover:text-brand-300 hover:underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${className}`}
    >
      {contestName}
    </a>
  );
}

/** The side of the line and the sign both say up or down, so the colour is only an extra cue. */
function Change({ delta, largest, barWidth }: { delta: number | null; largest: number; barWidth: string }) {
  return (
    <span className="flex items-center justify-end gap-1.5 md:gap-2">
      <span aria-hidden="true" className={`relative h-1.5 ${barWidth}`}>
        <span className="absolute left-1/2 -inset-y-1 w-px -translate-x-1/2 bg-surface-300 dark:bg-surface-600" />
        {delta !== null && delta !== 0 && (
          <span
            className={`${styles.change} ${delta > 0 ? styles.gain : styles.loss}`}
            style={{ width: `${Math.min(50, (Math.abs(delta) / largest) * 50)}%` }}
          />
        )}
      </span>
      <span
        className="w-9 md:w-10 text-right font-medium text-surface-500 dark:text-surface-400"
        style={{ color: delta === null ? undefined : deltaColor(delta) }}
      >
        {delta === null ? '—' : signed(delta)}
      </span>
    </span>
  );
}

/** Every rated round, newest first. */
export default function ContestLog({ contests }: { contests: RatingPoint[] }) {
  const [filter, setFilter] = useState<PlatformFilter>('all');
  const [page, setPage] = useState(1);
  const [goingBack, setGoingBack] = useState(false);

  const filters = useMemo(() => {
    const count = (n: number) => <span className="font-medium text-surface-500 dark:text-surface-400 tabular-nums">{n}</span>;
    const platform = (key: RatingPoint['platform'], short: string) => {
      const rounds = contests.filter((c) => c.platform === key).length;
      return {
        key,
        label: (
          <>
            <span aria-hidden="true" className="sm:hidden">
              {short}
            </span>
            <span className="sr-only sm:not-sr-only">{key}</span>
            {count(rounds)}
          </>
        ),
      };
    };
    return [{ key: 'all' as const, label: <>All {count(contests.length)}</> }, platform('Codeforces', 'CF'), platform('LeetCode', 'LC')];
  }, [contests]);

  // One scale for the whole history, so bars can be compared across pages and filters.
  // A first Codeforces round counts from 0 and would make every other bar tiny.
  const largest = useMemo(
    () => Math.max(1, ...contests.filter((c) => c.oldRating).map((c) => Math.abs(c.delta ?? 0))),
    [contests]
  );

  const filtered = useMemo(
    () => (filter === 'all' ? contests : contests.filter((c) => c.platform === filter)),
    [contests, filter]
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const turnTo = (next: number) => {
    setGoingBack(next < safePage);
    setPage(next);
  };

  // A new key plays the entrance again for the new rows
  const view = `${filter}-${safePage}`;
  const nth = (n: number) => ({ '--n': n }) as CSSProperties;
  const pagerButton =
    'inline-flex w-10 h-10 sm:w-8 sm:h-8 items-center justify-center rounded-lg border border-surface-200 dark:border-surface-700/70 text-surface-600 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-850 hover:border-surface-300 dark:hover:border-surface-600 transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

  return (
    <InView as="section" className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 mb-3">
        <h2 className="panel-title">
          Contest log <span className="ml-0.5 font-medium text-surface-500 dark:text-surface-400 tabular-nums">{filtered.length}</span>
        </h2>
        <SegmentedControl
          items={filters}
          value={filter}
          onChange={(key) => {
            setFilter(key);
            setGoingBack(false);
            setPage(1);
          }}
          ariaLabel="Platform"
          size="card"
        />
      </div>

      <div
        className={`${totalPages > 1 ? styles.fullPage : ''} ${goingBack ? styles.back : ''} overflow-x-clip tabular-nums md:-mx-5`}
        style={{ '--rows': PAGE_SIZE } as CSSProperties}
      >
        {rows.length === 0 && (
          <p className="py-10 text-center text-[13px] text-surface-500 dark:text-surface-400">
            No rated {filter} contests recorded yet.
          </p>
        )}

        {rows.length > 0 && (
          <table className="hidden md:table table-fixed w-full border-separate border-spacing-0 text-left text-[13px]">
            <thead className="text-xs text-surface-500 dark:text-surface-400">
              <tr className="[&>th]:h-8 [&>th]:font-medium [&>th]:border-b [&>th]:border-surface-200 dark:[&>th]:border-surface-800">
                <th className="w-20 pl-5">Platform</th>
                <th>Contest</th>
                <th className="w-[78px] lg:w-24 text-right">Rank</th>
                <th className="w-[60px] lg:w-[72px] text-right">Solved</th>
                <th className="w-14 lg:w-[72px] text-right">Rating</th>
                <th className="w-28 lg:w-44 text-right">Change</th>
                <th className="w-[122px] lg:w-[138px] pr-5 text-right">Date</th>
              </tr>
            </thead>
            <tbody key={view}>
              {rows.map((c, i) => (
                <tr key={c.id} style={nth(i)} className={`${styles.row} ${styles.logRow} whitespace-nowrap`}>
                  <td className="pl-5">
                    <span className="flex items-center gap-2 text-surface-600 dark:text-surface-300">
                      <PlatformLogo platform={c.platform} framed className="w-5 h-5" />
                      {c.platform === 'Codeforces' ? 'CF' : 'LC'}
                    </span>
                  </td>
                  <td className="font-medium text-surface-900 dark:text-surface-100">
                    <ContestName contest={c} className="block truncate py-1 -mx-1 px-1" />
                  </td>
                  <td className="text-right text-surface-700 dark:text-surface-200">{rankText(c)}</td>
                  <td className="text-right text-surface-500 dark:text-surface-400">{solvedText(c)}</td>
                  <td className="text-right font-semibold" style={{ color: ratingColor(c) }}>
                    {c.newRating}
                  </td>
                  <td className="text-right">
                    <Change delta={c.delta} largest={largest} barWidth="w-12 lg:w-24" />
                  </td>
                  <td className="pr-5 text-right text-surface-500 dark:text-surface-400">{formatShortDateLabel(c.dateISO)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <ul
          key={`list-${view}`}
          className="md:hidden border-t border-surface-200/80 dark:border-surface-800 divide-y divide-surface-200/80 dark:divide-surface-800"
        >
          {rows.map((c, i) => (
            <li key={c.id} style={nth(i)} className={`${styles.row} relative py-3 flex gap-3`}>
              <PlatformLogo platform={c.platform} framed className="w-6 h-6 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-[13px] leading-5 font-medium text-surface-900 dark:text-surface-100">
                    <ContestName contest={c} className="line-clamp-2 -my-0.5 py-0.5 after:absolute after:inset-0" />
                  </div>
                  <span className="text-sm leading-5 font-semibold" style={{ color: ratingColor(c) }}>
                    {c.newRating}
                  </span>
                </div>
                <div className="mt-0.5 flex items-end justify-between gap-3 text-xs text-surface-500 dark:text-surface-400">
                  <span className="whitespace-nowrap">
                    <span className="block">
                      Rank {rankText(c)} · Solved {solvedText(c)}
                    </span>
                    {formatShortDateLabel(c.dateISO)}
                  </span>
                  <Change delta={c.delta} largest={largest} barWidth="w-12" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between gap-3 text-xs">
          <span className="text-surface-500 dark:text-surface-400 tabular-nums">
            Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => turnTo(safePage - 1)}
              disabled={safePage <= 1}
              className={pagerButton}
              aria-label="Previous contests page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="min-w-[52px] text-center font-medium text-surface-700 dark:text-surface-200 tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => turnTo(safePage + 1)}
              disabled={safePage >= totalPages}
              className={pagerButton}
              aria-label="Next contests page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </InView>
  );
}
