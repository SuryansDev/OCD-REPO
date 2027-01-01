import { clearPageCache } from '@/lib/pageCache';
import { signedInUserId } from '@/lib/signedInUser';
import type { MentorOption, UserProfile, Task, ScheduledTask, SheetSchedule } from '@/lib/types';

export interface WeekInfo {
  /** When this week's board resets. */
  ends_at: string | null;
  last_winners: { user_id: string; full_name: string; year: string | null; solved: number }[];
}

export interface DashboardCacheData {
  profile: UserProfile | null;
  myTasks: Task[];
  myMentees: UserProfile[];
  myMentors: UserProfile[];
  assignedTasks: any[];
  menteeAllTasks: any[];
  allUsers: MentorOption[];
  pendingRequests: any[];
  incomingRequests: any[];
  scheduledTasks: ScheduledTask[];
  leaderboardData: any[];
  latestContests: {
    lc?: { title?: string; titleSlug?: string; startTime?: string; duration?: number };
    cf?: { id?: number; name?: string; relatedNames?: string[]; startTime?: string; totalContestParticipants?: number | null };
  };
  week: WeekInfo | null;
  sheets: SheetSchedule[];
  timestamp: number;
}

export type DashboardData = Omit<DashboardCacheData, 'timestamp'>;

export const EMPTY_DASHBOARD: DashboardData = {
  profile: null,
  myTasks: [],
  myMentees: [],
  myMentors: [],
  assignedTasks: [],
  menteeAllTasks: [],
  allUsers: [],
  pendingRequests: [],
  incomingRequests: [],
  scheduledTasks: [],
  leaderboardData: [],
  latestContests: {},
  week: null,
  sheets: [],
};

let memoryCache: DashboardCacheData | null = null;
const CACHE_KEY = 'ocd_dashboard_cache';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache validity

const isMine = (data: { profile: UserProfile | null } | null) => {
  const userId = signedInUserId();
  return Boolean(userId && data?.profile?.id === userId);
};

/** What the signed-in person saw last. A copy of anybody else is thrown away. */
export function getDashboardCache(): DashboardCacheData | null {
  if (typeof window === 'undefined') return null;
  if (!memoryCache) {
    try {
      memoryCache = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
    } catch {
      // ignore parse or storage errors
    }
  }
  if (!memoryCache) return null;
  if (!isMine(memoryCache)) {
    dropCopies();
    return null;
  }
  return Date.now() - memoryCache.timestamp < CACHE_TTL_MS ? memoryCache : null;
}

/**
 * `userId`: whose data this is, needed when the profile is not part of it.
 * Nothing is kept once that person has signed out, also when the answer was still on its way then.
 */
export function setDashboardCache(data: Partial<DashboardCacheData>, userId = data.profile?.id) {
  if (typeof window === 'undefined' || !userId || userId !== signedInUserId()) return;
  const updated: DashboardCacheData = {
    ...(getDashboardCache() || EMPTY_DASHBOARD),
    ...data,
    timestamp: Date.now(),
  };
  // Without a profile nobody could tell later whose lists these are
  if (!isMine(updated)) return;

  memoryCache = updated;
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(updated));
  } catch {
    // Full or blocked. An older copy must not come back after a reload
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function updateCachedProfile(updatedProfile: Partial<UserProfile>) {
  const current = getDashboardCache();
  if (current?.profile) {
    setDashboardCache({
      profile: {
        ...current.profile,
        ...updatedProfile,
      },
    });
  }
}

function dropCopies() {
  memoryCache = null;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function clearDashboardCache() {
  dropCopies();
  clearPageCache();
}
