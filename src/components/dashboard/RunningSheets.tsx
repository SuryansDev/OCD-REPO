'use client';

import { CP31_SHEET_LENGTH, getSheetProblem } from '@/lib/cp31';
import { formatScheduledDateLabel } from '@/lib/dateUtils';
import { getCFRatingTier } from '@/lib/ratingColors';
import { getTaskLink } from '@/lib/taskParser';
import type { SheetSchedule } from '@/lib/types';
import { Loader2, Pause, Play, X } from 'lucide-react';

const ICON_BUTTON =
  'p-2 rounded-lg border border-surface-200 dark:border-surface-700 text-surface-500 dark:text-surface-300 transition-all active:scale-90 disabled:opacity-50';

export function sheetAudience(sheet: SheetSchedule, viewerId?: string): string {
  if (sheet.target_year === 'all') return 'All students';
  if (sheet.target_year) return `Year ${sheet.target_year}`;
  return sheet.mentor_id === viewerId ? 'My cohort' : `${sheet.mentor?.full_name || 'A mentor'}'s cohort`;
}

function SheetRow({ sheet, todayIST, viewerId, busy, onChange }: {
  sheet: SheetSchedule;
  todayIST: string;
  viewerId?: string;
  busy: boolean;
  onChange: (sheet: SheetSchedule, action: 'pause' | 'resume' | 'cancel') => void;
}) {
  const done = sheet.next_index;
  const paused = sheet.status === 'paused';
  const sentToday = sheet.last_rollout_date === todayIST;
  const shown = getSheetProblem(sheet.rating, sentToday ? done - 1 : done);

  const label = paused
    ? 'Next, once resumed'
    : sentToday
    ? 'Today'
    : sheet.start_date > todayIST
    ? `Starts ${formatScheduledDateLabel(sheet.start_date, todayIST)}`
    : 'Up next';

  return (
    <li className={`rounded-2xl border bg-white dark:bg-surface-850 p-4 transition-all duration-300 hover:shadow-md animate-slide-up ${
      paused ? 'border-dashed border-surface-300 dark:border-surface-700' : 'border-brand-200 dark:border-brand-900/70'
    }`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className={`text-2xl leading-none font-black tabular-nums ${getCFRatingTier(sheet.rating).colorClass}`}>{sheet.rating}</span>
            <span className="text-xs font-semibold text-surface-500 dark:text-surface-400">{sheetAudience(sheet, viewerId)}</span>
            {paused && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">Paused</span>
            )}
          </div>
          <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
            Started by {sheet.mentor_id === viewerId ? 'you' : sheet.mentor?.full_name || 'someone else'}
          </p>
          {shown && (
            <p className="text-xs text-surface-600 dark:text-surface-300 mt-1 truncate">
              <span className="font-semibold text-surface-500 dark:text-surface-400">{label}: </span>
              <a
                href={getTaskLink({ platform: 'Codeforces', problem_slug_or_id: shown.id })}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-surface-900 dark:text-surface-100 hover:text-brand-600 dark:hover:text-brand-400 hover:underline"
              >
                {shown.title}
              </a>
            </p>
          )}
        </div>

        {sheet.can_manage && <div className="flex gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChange(sheet, paused ? 'resume' : 'pause')}
            disabled={busy}
            aria-label={`${paused ? 'Resume' : 'Pause'} CP-31 ${sheet.rating}`}
            title={paused ? 'Resume' : 'Pause'}
            className={`${ICON_BUTTON} hover:text-brand-600 hover:border-brand-400 dark:hover:text-brand-300`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onChange(sheet, 'cancel')}
            disabled={busy}
            aria-label={`Stop CP-31 ${sheet.rating}`}
            title="Stop this sheet"
            className={`${ICON_BUTTON} hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 dark:hover:border-red-800`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>}
      </div>

      <div className="flex items-center gap-3 mt-3">
        <div className="flex-1 flex gap-[3px]" role="img" aria-label={`${done} of ${CP31_SHEET_LENGTH} questions handed out`}>
          {Array.from({ length: CP31_SHEET_LENGTH }, (_, i) => (
            <span
              key={i}
              style={i < done ? { animationDelay: `${i * 20}ms` } : undefined}
              className={`h-2 flex-1 rounded-[2px] ${
                i < done
                  ? `motion-safe:animate-pop ${paused ? 'bg-surface-400 dark:bg-surface-500' : 'bg-gradient-to-t from-brand-600 to-brand-400'}`
                  : 'bg-surface-200 dark:bg-surface-700'
              }`}
            />
          ))}
        </div>
        <span className="text-xs font-bold tabular-nums text-surface-600 dark:text-surface-300">{done}/{CP31_SHEET_LENGTH}</span>
      </div>
    </li>
  );
}

/** CP-31 ratings being handed out, with their progress and controls. */
export default function RunningSheets({ sheets, ...row }: {
  sheets: SheetSchedule[];
  todayIST: string;
  viewerId?: string;
  busySheetIds: ReadonlySet<number>;
  onChange: (sheet: SheetSchedule, action: 'pause' | 'resume' | 'cancel') => void;
}) {
  if (sheets.length === 0) return null;
  const { busySheetIds, ...rest } = row;

  return (
    <div className="mt-6 pt-5 border-t border-brand-200 dark:border-brand-900/60">
      <h4 className="text-sm font-bold text-surface-900 dark:text-surface-100 mb-3">CP-31 sheets, one question a day from each</h4>
      <ul className="space-y-3">
        {sheets.map((sheet) => (
          <SheetRow key={sheet.id} sheet={sheet} busy={busySheetIds.has(sheet.id)} {...rest} />
        ))}
      </ul>
    </div>
  );
}
