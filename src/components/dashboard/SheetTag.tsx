import { getCp31Problem } from '@/lib/cp31';

/** Small "CP-31 1200" label for problems that belong to the sheet. */
export default function SheetTag({ problemId }: { problemId: string }) {
  const problem = getCp31Problem(problemId);
  if (!problem) return null;
  return (
    <span
      className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-brand-50 text-brand-700 border border-brand-200/80 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-800/70"
      title={`CP-31 sheet, rating ${problem.rating}, question ${problem.position} of 31`}
    >
      {problem.rating}
    </span>
  );
}
