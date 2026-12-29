'use client';

import { getTodayIST } from '@/lib/dateUtils';
import { DAYS_PER_FREEZE, FREEZE_LIMIT, type Streak } from '@/lib/streaks';
import { Snowflake } from 'lucide-react';

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Two snowflakes, filled when ready, and what happens next. */
export default function FreezeStatus({ streak, hasPending }: { streak: Streak; hasPending: boolean }) {
  const solvedToday = streak.lastSolveDate === getTodayIST();
  const { freezes, daysToNextFreeze, current, safeToday } = streak;
  const next = daysToNextFreeze === null
    ? 'You have as many as you can keep.'
    : `Solve on ${plural(daysToNextFreeze, 'more day')} to earn ${freezes ? 'another' : 'one'}.`;
  const tonight = current === 0 || solvedToday
    ? null
    : !hasPending
    ? 'Nothing is pending, so your streak is safe.'
    : safeToday
    ? 'Nothing solved today yet. If you miss it, a freeze keeps your streak.'
    : 'Nothing solved today yet. Solve one before midnight to keep your streak.';

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-surface-500 dark:text-surface-400">
      <span className="inline-flex items-center gap-1.5 font-bold px-2.5 py-1 rounded-full border bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800/70">
        <span aria-hidden="true" className="flex gap-0.5">
          {Array.from({ length: FREEZE_LIMIT }, (_, i) => (
            <Snowflake key={i} className={`w-3.5 h-3.5 ${i < freezes ? 'text-sky-600 dark:text-sky-300' : 'text-sky-600/25 dark:text-sky-300/25'}`} />
          ))}
        </span>
        {freezes > 0 ? `${plural(freezes, 'streak freeze')} ready` : 'No streak freezes left'}
      </span>
      <span title={`One freeze for every ${DAYS_PER_FREEZE} days with a solve. It is used by itself when you miss a day.`}>{next}</span>
      {tonight && <span className={safeToday ? '' : 'font-semibold text-amber-700 dark:text-amber-300'}>{tonight}</span>}
    </div>
  );
}
