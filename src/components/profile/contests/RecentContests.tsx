import type { CSSProperties } from 'react';
import { ArrowUpRight, Trophy } from 'lucide-react';
import PlatformLogo from '@/components/PlatformLogo';
import { formatShortDateLabel, type RatingPoint } from '@/lib/profileAnalytics';
import { signed } from '../rating/scale';
import { deltaColor, rankText, ratingColor } from './format';
import styles from './contests.module.css';

/** Fewer rows than this leave a gap when the panel stretches to the height of the chart beside it. */
const ENOUGH_ROWS = 5;

const ROW = 'flex h-full items-center gap-3 px-4 sm:px-5 py-2';

function Round({ contest }: { contest: RatingPoint }) {
  const { contestName, contestUrl, delta } = contest;
  const content = (
    <>
      <PlatformLogo platform={contest.platform} framed className="w-6 h-6" />
      <span className="min-w-0 flex-1">
        <span title={contestName} className="block truncate text-[13px] leading-5 font-medium text-surface-900 dark:text-surface-100">
          {contestName}
        </span>
        <span className="flex items-center text-xs text-surface-500 dark:text-surface-400 whitespace-nowrap">
          {formatShortDateLabel(contest.dateISO)}
          <span aria-hidden="true" className="mx-1.5 w-[3px] h-[3px] rounded-full bg-surface-300 dark:bg-surface-600" />
          Rank {rankText(contest)}
          {contestUrl && (
            <ArrowUpRight
              aria-hidden="true"
              className="w-3.5 h-3.5 ml-1 opacity-0 -translate-x-1 translate-y-1 transition duration-200 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:translate-y-0"
            />
          )}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm leading-5 font-semibold" style={{ color: ratingColor(contest) }}>
          {contest.newRating}
        </span>
        <span
          className="block text-xs font-medium text-surface-500 dark:text-surface-400"
          style={{ color: delta === null ? undefined : deltaColor(delta) }}
        >
          {delta === null ? '—' : signed(delta)}
        </span>
      </span>
    </>
  );

  if (!contestUrl) return <div className={ROW}>{content}</div>;
  return (
    <a
      href={contestUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`group ${ROW} transition-colors duration-150 hover:bg-surface-50 dark:hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500`}
    >
      {content}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Goes inside a padded .panel: the rows reach its edges. */
export default function RecentContests({ contests }: { contests: RatingPoint[] }) {
  if (contests.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 py-10 text-center">
        <span className="flex w-10 h-10 items-center justify-center rounded-xl border border-surface-200/80 dark:border-surface-800 text-surface-400 dark:text-surface-500">
          <Trophy className="w-[18px] h-[18px]" strokeWidth={1.75} />
        </span>
        <p className="text-[13px] text-surface-500 dark:text-surface-400">No recent contests synced yet.</p>
      </div>
    );
  }

  const sparse = contests.length < ENOUGH_ROWS;
  return (
    <div className="-mx-4 sm:-mx-5 flex-1 flex flex-col border-y border-surface-200/80 dark:border-surface-800">
      <ul className={`${sparse ? '' : 'lg:flex-1'} flex flex-col divide-y divide-surface-200/80 dark:divide-surface-800 tabular-nums`}>
        {contests.map((contest, i) => (
          <li key={contest.id} className="rise flex-1 min-h-[54px] max-h-[76px]" style={{ '--i': i } as CSSProperties}>
            <Round contest={contest} />
          </li>
        ))}
      </ul>
      {sparse && (
        <div className="hidden lg:block relative flex-1">
          <div aria-hidden="true" className={`absolute inset-0 ${styles.emptyRows}`} />
          <p className={`relative ${ROW} max-h-[54px] text-xs text-surface-500 dark:text-surface-400`}>
            <span aria-hidden="true" className="w-6 h-6 shrink-0 rounded-md border border-dashed border-surface-300 dark:border-surface-700" />
            The next rated rounds will show up here.
          </p>
        </div>
      )}
    </div>
  );
}
