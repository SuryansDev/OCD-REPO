import { useState } from 'react';
import { CheckCircle2, CircleAlert, Clock, Loader2, XCircle } from 'lucide-react';
import type { JudgePlatform } from '@/lib/judge';
import { cn } from '@/lib/utils';
import { isAccepted } from './marks';
import type { TrackedSubmission } from './useSubmissions';

const SHOWN = 3;

function reportText({ report, message, completed, verdict }: TrackedSubmission, platform: JudgePlatform): string {
  switch (report) {
    case 'sending':
      return 'Telling OCD…';
    case 'confirmed':
      return completed > 0 ? 'Assignment done' : isAccepted(verdict) ? 'Confirmed' : 'Recorded';
    case 'waiting':
      return platform === 'AtCoder' ? 'AtCoder confirms this in a few minutes' : `Waiting for ${platform} to confirm`;
    case 'rejected':
    case 'older':
      return (message || 'Not counted').replace(/^t/, 'T');
    case 'later':
      return 'Not confirmed yet. OCD checks again in its daily sync';
    default:
      return '';
  }
}

function Verdict({ verdict, label, report }: TrackedSubmission) {
  const refused = report === 'rejected';
  const unknown = report === 'older';
  // Until OCD has looked, it can be the verdict of an older submission
  const checking = report === 'sending' && isAccepted(verdict);
  const [Icon, look] =
    refused
      ? [CircleAlert, 'text-amber-700 dark:text-amber-400']
      : unknown || (verdict === 'pending' && report === 'later')
      ? [Clock, 'text-surface-500 dark:text-surface-400']
      : verdict === 'pending' || checking
      ? [Loader2, 'text-surface-500 dark:text-surface-400 [&>svg]:animate-spin']
      : isAccepted(verdict)
      ? [CheckCircle2, 'text-emerald-700 dark:text-emerald-400']
      : [XCircle, 'text-red-600 dark:text-red-400'];
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold', look)}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {refused ? 'Not counted' : unknown ? 'Result not known here' : checking ? 'Checking' : label}
    </span>
  );
}

/** What was submitted from this page, newest first. */
export default function SubmissionList({ submissions, platform }: {
  submissions: TrackedSubmission[];
  platform: JudgePlatform;
}) {
  const [showAll, setShowAll] = useState(false);
  if (submissions.length === 0) return null;
  const shown = showAll ? submissions : submissions.slice(0, SHOWN);

  return (
    <section aria-label="My submissions" aria-live="polite" className="rounded-xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 text-xs overflow-hidden">
      <ul className="divide-y divide-surface-100 dark:divide-surface-800">
        {shown.map((s) => (
          <li key={s.submissionId} className="row-in flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3.5 py-2">
            <Verdict {...s} />
            <span className={cn('text-surface-500 dark:text-surface-400', s.report === 'rejected' && 'text-amber-700 dark:text-amber-400')}>
              {reportText(s, platform)}
            </span>
            {s.url && (
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Submission ${s.submissionId} on ${platform}`}
                className="ml-auto font-mono text-[11px] text-surface-500 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 hover:underline"
              >
                #{s.submissionId}
              </a>
            )}
          </li>
        ))}
      </ul>
      {submissions.length > SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="w-full px-3.5 py-1.5 border-t border-surface-100 dark:border-surface-800 text-left font-medium text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100"
        >
          {showAll ? 'Show fewer' : `Show all ${submissions.length}`}
        </button>
      )}
    </section>
  );
}
