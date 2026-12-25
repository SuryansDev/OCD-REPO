import type { CSSProperties } from 'react';
import type { LeaderboardTierResult } from '@/lib/ratingColors';
import { SERIES, tierColor } from '../rating/scale';
import { tierProgress } from '../ui/tier';

interface RankLadderProps {
  tier: LeaderboardTierResult;
  /** While loading or after a failure the tier is not known, which is not the same as unrated. */
  state?: 'loading' | 'failed' | 'ready';
}

/** Every tier of the platform as one step. The steps already climbed are filled in their own colours. */
export default function RankLadder({ tier, state = 'ready' }: RankLadderProps) {
  const series = tier.platform === 'lc' ? 'lc' : 'cf';
  const { platform, tiers } = SERIES[series];
  const rating = tier.platform === 'none' ? null : tier.rating;
  const progress = rating ? tierProgress(rating, series) : null;
  const at = progress ? tiers.findIndex(({ from }) => from === progress.from) : -1;

  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 min-h-5 text-[13px] leading-5 text-surface-600 dark:text-surface-300">
        {state === 'loading' ? (
          <>
            <span className="skeleton !rounded-md h-3 w-32 self-center" />
            <span className="skeleton !rounded-md h-3 w-40 self-center" />
          </>
        ) : progress ? (
          <>
            <span>
              <span className="font-semibold" style={{ color: tierColor(progress.tier) }}>{progress.tier.label}</span>
              <span className="sr-only sm:not-sr-only"> on {platform}</span>
            </span>
            {progress.next ? (
              <span className="tabular-nums">
                <span className="font-semibold text-surface-900 dark:text-white">{progress.toGo}</span>
                {progress.toGo === 1 ? ' point to ' : ' points to '}
                <span className="font-medium" style={{ color: tierColor(progress.next) }}>{progress.next.label}</span>
              </span>
            ) : (
              <span>Highest tier reached</span>
            )}
          </>
        ) : (
          <>
            <span className="font-semibold text-surface-900 dark:text-white">{state === 'failed' ? 'Rank' : 'Unrated'}</span>
            <span>{state === 'failed' ? 'Could not load' : 'No rating to show'}</span>
          </>
        )}
      </p>
      <span aria-hidden="true" className="mt-2 flex gap-[3px]">
        {tiers.map(({ from, tier: step }, i) => {
          const color = tierColor(step);
          const tinted = at >= 0 && (i === at || i === at + 1);
          const percent = i < at ? 100 : i === at ? progress!.percent : 0;
          return (
            <span
              key={from}
              title={i === 0 ? `${step.label}, below ${tiers[1].from}` : `${step.label}, from ${from}`}
              className="group relative flex-1 h-1.5"
            >
              <span className="absolute inset-0 overflow-hidden rounded-[1px] group-first:rounded-l-full group-last:rounded-r-full">
                {/* The next tier shows its colour. The ones after it stay quiet. */}
                <span
                  className={`absolute inset-0 ${tinted ? 'opacity-30' : 'bg-surface-900/[0.08] dark:bg-white/[0.1]'}`}
                  style={tinted ? { backgroundColor: color } : undefined}
                />
                {percent > 0 && (
                  <span
                    className="grow-x absolute inset-y-0 left-0"
                    style={{ width: `${percent}%`, backgroundColor: color, animationDuration: '420ms', '--i': i * 1.6 } as CSSProperties}
                  />
                )}
              </span>
              {i === at && (
                <span
                  className="pop-in absolute -inset-y-[3px] w-[3px] -ml-[1.5px] rounded-full bg-surface-900 dark:bg-white shadow-[0_0_0_2px_var(--surface)]"
                  style={{ left: `${percent}%`, '--i': at * 1.6 + 6 } as CSSProperties}
                />
              )}
            </span>
          );
        })}
      </span>
    </div>
  );
}
