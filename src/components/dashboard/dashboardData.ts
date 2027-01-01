import { EMPTY_DASHBOARD, type DashboardCacheData, type DashboardData } from '@/lib/dashboardCache';
import { mergeDuplicateTasks } from './taskGroups';

/** What the server sent, as the dashboard keeps it. Lists that could not be loaded stay as they are. */
export function fromServer(core: any, schedule: any, sheets: any): Partial<DashboardData> {
  return {
    profile: core.profile,
    myTasks: mergeDuplicateTasks(core.myTasks),
    myMentees: core.mentees,
    myMentors: core.mentors,
    assignedTasks: mergeDuplicateTasks(core.assignedTasks),
    allUsers: core.users,
    pendingRequests: core.pendingRequests,
    incomingRequests: core.incomingRequests,
    ...(schedule ? { scheduledTasks: schedule.scheduledTasks || [] } : {}),
    ...(sheets ? { sheets: sheets.sheets || [] } : {}),
  };
}

/** The copy the browser kept. It can be from an older version of the site, so every list is checked. */
export function fromCache(cached: DashboardCacheData): DashboardData {
  const data: Record<string, unknown> = { ...EMPTY_DASHBOARD, ...cached };
  for (const [key, empty] of Object.entries(EMPTY_DASHBOARD)) {
    if (!Array.isArray(empty)) data[key] ??= empty;
    else data[key] = Array.isArray(data[key]) ? (data[key] as unknown[]).filter(Boolean) : empty;
  }
  return data as unknown as DashboardData;
}
