'use client';

import { CP31_RATINGS, CP31_SHEET_LENGTH, getSheetProblem } from '@/lib/cp31';
import { getCFRatingTier } from '@/lib/ratingColors';
import type { SheetSchedule } from '@/lib/types';
import { Check, Lock } from 'lucide-react';
import { sheetAudience } from './RunningSheets';

/** Shown in the assign form once a CP-31 link is recognised: choose which ratings to run. */
export default function SheetPicker({ selected, taken, viewerId, onChange }: {
  selected: number[];
  /** Sheets already running for some of these students. */
  taken: SheetSchedule[];
  viewerId?: string;
  onChange: (ratings: number[]) => void;
}) {
  const toggle = (rating: number) =>
    onChange(selected.includes(rating) ? selected.filter((r) => r !== rating) : [...selected, rating].sort((a, b) => a - b));

  return (
    <div className="rounded-2xl border-2 border-brand-300 dark:border-brand-700 bg-white dark:bg-surface-850 p-4 space-y-3 animate-scale-in">
      <div>
        <h4 className="text-sm font-black text-surface-900 dark:text-surface-100">CP-31 sheet found. Which ratings?</h4>
        <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
          Each rating hands out one of its {CP31_SHEET_LENGTH} questions a day until it runs out.
        </p>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2" role="group" aria-label="Ratings">
        {CP31_RATINGS.map((rating) => {
          const isRunning = taken.some((s) => s.rating === rating);
          const isOn = selected.includes(rating) && !isRunning;
          return (
            <button
              key={rating}
              type="button"
              onClick={() => toggle(rating)}
              disabled={isRunning}
              aria-pressed={isOn}
              title={isRunning ? 'Already running for these students' : getCFRatingTier(rating).label}
              className={`relative rounded-xl py-2 text-sm font-black tabular-nums transition-all duration-200 active:scale-95 ${
                isOn
                  ? 'bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-500/30 -translate-y-0.5'
                  : isRunning
                  ? 'bg-surface-100 dark:bg-surface-800 text-surface-400 dark:text-surface-500 cursor-not-allowed'
                  : `bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 hover:border-brand-400 hover:-translate-y-0.5 ${getCFRatingTier(rating).colorClass}`
              }`}
            >
              {rating}
              {isRunning && <span className="block text-[10px] font-semibold leading-tight">running</span>}
              {isOn && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center motion-safe:animate-pop">
                  <Check className="w-3 h-3" strokeWidth={3.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {taken.length > 0 && (
        <ul className="text-xs space-y-1 text-surface-600 dark:text-surface-300">
          {taken.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <span className="font-bold tabular-nums w-9 shrink-0">{s.rating}</span>
              <Lock className="w-3 h-3 shrink-0 text-surface-400" />
              <span>
                {s.status === 'paused' ? 'paused' : 'running'} for {sheetAudience(s, viewerId)}, started by{' '}
                {s.mentor_id === viewerId ? 'you' : s.mentor?.full_name || 'someone else'}
              </span>
            </li>
          ))}
        </ul>
      )}

      {selected.length > 0 && (
        <ul className="text-xs space-y-1 text-surface-600 dark:text-surface-300">
          {selected.map((rating) => (
            <li key={rating} className="flex gap-2 animate-fade-in">
              <span className="font-bold tabular-nums w-9 shrink-0">{rating}</span>
              <span className="truncate">first up: {getSheetProblem(rating, 0)?.title}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
