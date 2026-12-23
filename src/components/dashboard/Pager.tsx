'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

const ARROW =
  'p-1 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 disabled:opacity-40 disabled:cursor-not-allowed text-surface-600 dark:text-surface-300 transition-all shadow-sm';

/** Table footer with arrows and a slider. */
export default function Pager({ page, pages, perPage, total, noun, onChange }: {
  page: number;
  pages: number;
  perPage: number;
  total: number;
  noun: string;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-surface-50/70 dark:bg-surface-850/70 border-t border-surface-200 dark:border-surface-800">
      <span className="text-xs text-surface-500 dark:text-surface-400 font-medium order-2 sm:order-1 tabular-nums">
        Showing {total === 0 ? 0 : (page - 1) * perPage + 1}–{Math.min(page * perPage, total)} of {total} {noun}
      </span>

      <div className="flex items-center gap-2 order-1 sm:order-2">
        <button type="button" onClick={() => onChange(Math.max(1, page - 1))} disabled={page <= 1} className={ARROW} title="Previous page">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <input
          type="range"
          min="1"
          max={pages}
          value={page}
          onChange={(e) => onChange(Number(e.target.value))}
          disabled={pages <= 1}
          className="w-20 accent-brand-600 h-1.5 bg-surface-200 dark:bg-surface-700 rounded-lg cursor-pointer disabled:opacity-40"
          title={`Slide through ${noun}`}
          aria-label={`Page of ${noun}`}
        />
        <span className="text-xs font-semibold text-surface-700 dark:text-surface-200 min-w-[50px] text-center tabular-nums">
          {page} / {pages}
        </span>
        <button type="button" onClick={() => onChange(Math.min(pages, page + 1))} disabled={page >= pages} className={ARROW} title="Next page">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
