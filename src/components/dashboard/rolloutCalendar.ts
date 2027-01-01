import { extractTargetYear, formatProblemTitle } from '@/lib/taskParser';
import type { Platform, ScheduledTask, Task } from '@/lib/types';
import { mergeDuplicateTasks } from './taskGroups';

export type AudienceFilter = 'all' | '1' | '2' | '3' | '4' | 'cohort';

/** Whether a scheduled question is for the chosen audience. One for all years is for each of them. */
export function isScheduledFor(task: Pick<ScheduledTask, 'target_year' | 'problem_slug_or_id'>, filter: AudienceFilter): boolean {
  const year = extractTargetYear(task);
  if (filter === 'all') return true;
  return filter === 'cohort' ? !year : year === filter || year === 'all';
}

/** A question that has been handed out on a day, with everybody who got it. */
export interface ActiveProblem {
  key: string;
  platform: Platform;
  problem_slug_or_id: string;
  totalAssigned: number;
  completedCount: number;
  targetYears: Set<string>;
  /** At least one of my own mentees got it. */
  forCohort: boolean;
  sampleTask: Task;
}

/** By date, then by problem. Two mentors can give a student the same question: that is still one. */
export function groupActiveProblems(tasks: Task[], yearOf: Map<string, string>, menteeIds: ReadonlySet<string>): Map<string, ActiveProblem[]> {
  const days = new Map<string, Map<string, ActiveProblem>>();
  for (const task of mergeDuplicateTasks(tasks) as Task[]) {
    if (!task.assigned_date) continue;
    const day = days.get(task.assigned_date) ?? new Map<string, ActiveProblem>();
    days.set(task.assigned_date, day);

    const key = `${task.platform}-${task.problem_slug_or_id}`;
    const problem = day.get(key) ?? {
      key,
      platform: task.platform,
      problem_slug_or_id: task.problem_slug_or_id,
      totalAssigned: 0,
      completedCount: 0,
      targetYears: new Set<string>(),
      forCohort: false,
      sampleTask: task,
    };
    day.set(key, problem);

    problem.totalAssigned += 1;
    if (task.status === 'Completed') problem.completedCount += 1;
    if (menteeIds.has(task.assigned_to)) problem.forCohort = true;
    const year = yearOf.get(task.assigned_to);
    if (year) problem.targetYears.add(year);
  }
  return new Map(Array.from(days, ([date, problems]) => [date, Array.from(problems.values())]));
}

export function isActiveFor(problem: ActiveProblem, filter: AudienceFilter): boolean {
  if (filter === 'all') return true;
  return filter === 'cohort' ? problem.forCohort || problem.targetYears.size === 0 : problem.targetYears.has(filter);
}

/** Looks in the name as it is shown, in the id, the platform, the date and the audience. */
export function matchesQueueSearch(task: ScheduledTask, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const year = extractTargetYear(task);
  return [
    formatProblemTitle(task.problem_slug_or_id, task.platform),
    task.problem_slug_or_id,
    task.platform,
    task.scheduled_date,
    year ? (year === 'all' ? 'all years' : `year ${year}`) : 'cohort',
  ].some((text) => text.toLowerCase().includes(q));
}
