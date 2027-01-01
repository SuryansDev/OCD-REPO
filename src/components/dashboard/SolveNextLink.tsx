import { solvePath } from '@/lib/judge';
import { formatProblemTitle, getTaskLink } from '@/lib/taskParser';
import type { Task } from '@/lib/types';
import { ArrowRight, ExternalLink } from 'lucide-react';

/** Opens the newest pending question. Sits beside Quick Sync and matches its size. */
export default function SolveNextLink({ task }: { task: Task }) {
  const title = formatProblemTitle(task.problem_slug_or_id, task.platform);
  const onSite = solvePath(task.platform, task.problem_slug_or_id);
  const Icon = onSite ? ArrowRight : ExternalLink;
  const label = task.platform === 'YouTube' ? 'Watch next' : 'Solve next';
  return (
    <a
      href={onSite ?? getTaskLink(task)}
      {...(onSite ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
      title={title}
      aria-label={`${label}: ${title} on ${task.platform}`}
      className="btn-secondary py-2 px-4 text-xs min-w-0"
    >
      <span className="shrink-0 text-surface-500 dark:text-surface-400">{label}</span>
      <span className="truncate sm:max-w-[13rem]">{title}</span>
      <Icon className="w-3.5 h-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
    </a>
  );
}
