import type { Task, UserProfile } from '@/lib/types';

const TWO_DAYS_MS = 48 * 60 * 60 * 1000;

/** Keeps one row per student, problem and day, preferring the completed one. */
export function mergeDuplicateTasks(tasks: any[]): any[] {
  const byKey = new Map<string, any>();
  for (const task of tasks || []) {
    const key = `${task.assigned_to}-${task.platform}-${task.problem_slug_or_id}-${task.assigned_date}`;
    const existing = byKey.get(key);
    if (!existing || (existing.status !== 'Completed' && task.status === 'Completed')) byKey.set(key, task);
  }
  return Array.from(byKey.values());
}

/** The newest pending task, or null when everything is done. */
export function pickNextTask(tasks: Task[]): Task | null {
  return tasks.reduce<Task | null>((best, t) => {
    if (t.status === 'Completed') return best;
    const newer = best && (t.assigned_date.localeCompare(best.assigned_date) || t.id - best.id) > 0;
    return !best || newer ? t : best;
  }, null);
}

export interface TaskGroup {
  key: string;
  platform: string;
  problem_slug_or_id: string;
  assigned_date: string;
  tasks: any[];
}

/** One group per problem and day, newest first, holding every student's copy of it. */
export function groupTasks(tasks: any[]): TaskGroup[] {
  const groups = new Map<string, TaskGroup>();
  for (const task of mergeDuplicateTasks(tasks)) {
    const key = `${task.platform}-${task.problem_slug_or_id}-${task.assigned_date}`;
    const group = groups.get(key);
    if (group) group.tasks.push(task);
    else {
      groups.set(key, {
        key,
        platform: task.platform,
        problem_slug_or_id: task.problem_slug_or_id,
        assigned_date: task.assigned_date,
        tasks: [task],
      });
    }
  }
  return Array.from(groups.values()).sort((a, b) => (b.assigned_date || '').localeCompare(a.assigned_date || ''));
}

export interface MenteeStats {
  totalAssigned: number;
  totalCompleted: number;
  tasks: any[];
  /** A task has been waiting for over 48 hours, and none was finished in that time. */
  hasAlert: boolean;
  lastCompletedTime: number;
}

export function getMenteeStats(mentees: UserProfile[], tasks: any[]): Record<string, MenteeStats> {
  const byMentee = new Map<string, any[]>();
  for (const task of mergeDuplicateTasks(tasks)) {
    const list = byMentee.get(task.assigned_to);
    if (list) list.push(task);
    else byMentee.set(task.assigned_to, [task]);
  }

  const stats: Record<string, MenteeStats> = {};
  for (const mentee of mentees) {
    const own = byMentee.get(mentee.id) || [];
    const completed = own.filter((t) => t.status === 'Completed');
    const oldestPending = Math.min(...own.filter((t) => t.status !== 'Completed').map((t) => Date.parse(t.created_at || t.assigned_date)));
    const lastCompletedTime = Math.max(0, ...completed.map((t) => (t.completed_at ? Date.parse(t.completed_at) : 0)));
    stats[mentee.id] = {
      totalAssigned: own.length,
      totalCompleted: completed.length,
      tasks: own,
      hasAlert: Date.now() - Math.max(oldestPending, lastCompletedTime) > TWO_DAYS_MS,
      lastCompletedTime,
    };
  }
  return stats;
}
