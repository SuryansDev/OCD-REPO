'use client';

import { useState } from 'react';
import type { RatingBucket } from '@/lib/profileAnalytics';
import { getCFRatingTier } from '@/lib/ratingColors';

/** Codeforces' tier hues, in steps that stay readable on both themes. */
function tierFill(minRating: number): string {
  if (minRating < 1200) return 'bg-gray-500 dark:bg-gray-400';
  if (minRating < 1400) return 'bg-green-600';
  if (minRating < 1600) return 'bg-cyan-600 dark:bg-cyan-500';
  if (minRating < 1900) return 'bg-blue-700 dark:bg-blue-600';
  if (minRating < 2100) return 'bg-purple-500 dark:bg-purple-400';
  if (minRating < 2400) return 'bg-orange-600 dark:bg-orange-500';
  return 'bg-red-600 dark:bg-red-500';
}

/** Solved problems by how hard Codeforces rates them. */
export default function RatingHistogram({ buckets }: { buckets: RatingBucket[] }) {
  const [active, setActive] = useState<number | null>(null);
  const most = Math.max(1, ...buckets.map((b) => b.count));
  const rated = buckets.reduce((sum, b) => sum + b.count, 0);

  const describe = (b: RatingBucket) =>
    `${getCFRatingTier(b.minRating || 800).label}, ${rated > 0 ? Math.round((b.count / rated) * 100) : 0}% of rated solves`;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-3">
        <h3 className="text-[13px] font-semibold leading-5 text-surface-900 dark:text-surface-100">Solved by problem rating</h3>
        <p className="stat-note" aria-live="polite">
          {active === null ? `${rated.toLocaleString()} rated problems` : `${buckets[active].bucket}: ${describe(buckets[active])}`}
        </p>
      </div>

      <ul className="flex items-stretch h-[150px]" onMouseLeave={() => setActive(null)}>
        {buckets.map((b, i) => (
          <li
            key={b.bucket}
            tabIndex={0}
            aria-label={`${b.bucket}: ${b.count} solved, ${describe(b)}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(i)}
            className="flex-1 min-w-0 flex flex-col rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <div className="flex-1 min-h-0 flex flex-col items-center justify-end border-b border-surface-300 dark:border-surface-700">
              <span
                className={`flex-1 min-h-0 w-full flex flex-col items-center justify-end transition-opacity duration-200 ${
                  active !== null && active !== i ? 'opacity-40' : ''
                }`}
              >
                <span className="rise text-xs font-medium leading-4 tabular-nums text-surface-900 dark:text-white mb-1" style={{ ['--i' as string]: i + 4 }}>
                  {b.count.toLocaleString()}
                </span>
                {b.count > 0 && (
                  <span
                    className={`grow-y block w-5 sm:w-6 rounded-t-[2px] ${tierFill(b.minRating)}`}
                    // The tallest column leaves room for the count above it
                    style={{ height: `${Math.max(2, (b.count / most) * 82)}%`, ['--i' as string]: i }}
                  />
                )}
              </span>
            </div>
            <span className="pt-1.5 min-h-[2.125rem] sm:min-h-0 text-center text-[11px] leading-[14px] text-surface-500 dark:text-surface-400 tabular-nums">
              {b.bucket}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
