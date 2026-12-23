'use client';

import type { ContestFilter } from './useLeaderboard';

const LOOK = {
  lc: {
    title: 'LeetCode Contest',
    box: 'from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/40 border-amber-200/80 dark:border-amber-800/80',
    tag: 'text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/80 border-amber-200/60 dark:border-amber-800/60',
    note: 'text-amber-700 dark:text-amber-300 bg-amber-200/60 dark:bg-amber-900/60',
    select: 'border-amber-300 dark:border-amber-700 focus:ring-amber-400',
    turnout: 'border-amber-200/60 dark:border-amber-800/60',
    count: 'text-amber-600 dark:text-amber-400',
  },
  cf: {
    title: 'Codeforces Contest',
    box: 'from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border-blue-200/80 dark:border-blue-800/80',
    tag: 'text-blue-700 dark:text-blue-300 bg-blue-100/80 dark:bg-blue-950/80 border-blue-200/60 dark:border-blue-800/60',
    note: 'text-blue-700 dark:text-blue-300 bg-blue-200/60 dark:bg-blue-900/60',
    select: 'border-blue-300 dark:border-blue-700 focus:ring-blue-400',
    turnout: 'border-blue-200/60 dark:border-blue-800/60',
    count: 'text-blue-600 dark:text-blue-400',
  },
};

/** Picks which contest the board ranks, and shows how many took part. */
export default function ContestBanner({ platform, contest }: {
  platform: 'lc' | 'cf';
  contest: ContestFilter & { turnout: number };
}) {
  const look = LOOK[platform];
  const { selected, setSelected, available, mostRecent, active, turnout } = contest;

  return (
    <div className={`bg-gradient-to-r ${look.box} border rounded-xl p-3 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm text-xs`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${look.tag}`}>{look.title}</span>
          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${look.note}`}>
            {selected === 'latest' ? 'Most Recent Available' : selected === 'all' ? 'All Recent' : 'Selected Contest'}
          </span>
        </div>
        {available.length > 1 ? (
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            aria-label={`${look.title} to rank`}
            className={`mt-1 font-bold text-surface-900 dark:text-surface-100 bg-white dark:bg-surface-800 border rounded-lg px-2.5 py-1 text-xs focus:ring-2 outline-none cursor-pointer max-w-full sm:max-w-md shadow-xs truncate ${look.select}`}
          >
            <option value="latest">⚡ Most Recent: {mostRecent}</option>
            <option value="all">🌐 All Recent (Every Member&apos;s Latest)</option>
            <optgroup label="Available Contests with Data">
              {available.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count} {c.count === 1 ? 'member' : 'members'})
                </option>
              ))}
            </optgroup>
          </select>
        ) : (
          <h4 className="font-bold text-surface-900 dark:text-surface-100 truncate mt-1">{active}</h4>
        )}
      </div>
      <div className={`bg-white/90 dark:bg-surface-850/90 border rounded-lg px-2.5 py-1 text-right shrink-0 self-start sm:self-center ${look.turnout}`}>
        <div className="text-[9px] font-bold uppercase text-surface-400">Turnout</div>
        <div className={`text-sm font-black ${look.count}`}>{turnout} members</div>
      </div>
    </div>
  );
}
