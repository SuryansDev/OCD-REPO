import type { Platform, PlatformSyncStatus, Task, UserProfile, UserStats } from './types';
import { getDateOffsetIST, stepDateString, toISTDateString } from './dateUtils';
import { formatCsesTaskTitle, getCsesTaskUrl } from './cses';

export interface RatingPoint {
  id: string;
  platform: 'Codeforces' | 'LeetCode';
  contestName: string;
  contestUrl?: string;
  dateISO: string;
  timestampMs: number;
  rank: number | null;
  oldRating: number | null;
  newRating: number;
  delta: number | null;
  problemsSolved?: number | null;
  totalProblems?: number | null;
  finishTimeSeconds?: number | null;
  trendDirection?: string | null;
}

export interface RatingSeriesStats {
  count: number;
  currentRating: number | null;
  peakRating: number | null;
  peakContestName: string | null;
  peakDateISO: string | null;
  minRating: number | null;
  bestRank: number | null;
  bestRankContestName: string | null;
  bestGain: number | null;
  bestGainContestName: string | null;
  netDelta: number | null;
  lastDelta: number | null;
}

export interface HeatmapDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isToday: boolean;
  ocdCount?: number;
  externalCount?: number;
}

export interface HeatmapGridResult {
  weeks: HeatmapDay[][];
  monthLabels: Array<{ label: string; weekIndex: number }>;
  totalCount: number;
  activeDays: number;
  maxDayCount: number;
}

export interface PlatformTaskBreakdown {
  platform: Platform;
  total: number;
  completed: number;
  pending: number;
  completionRate: number;
}

export interface TaskAnalyticsSummary {
  totalAssigned: number;
  completedCount: number;
  pendingCount: number;
  completionRate: number;
  completedToday: number;
  completedLast7Days: number;
  completedLast30Days: number;
  activeTaskDays: number;
  solvedToday: boolean;
  currentStreak: number;
  maxStreak: number;
  lastSolveDate: string | null;
  byPlatform: PlatformTaskBreakdown[];
  dailyTaskCounts: Record<string, number>;
}

export interface RatingBucket {
  bucket: string;
  minRating: number;
  color: string;
  count: number;
}

export interface TopicCount {
  tag: string;
  count: number;
}

export interface CodeforcesAnalytics {
  connected: boolean;
  handle: string | null;
  status: PlatformSyncStatus;
  errorMsg?: string | null;
  source: 'live' | 'cached_db' | 'missing' | 'error';
  avatar?: string | null;
  rankTitle?: string | null;
  maxRankTitle?: string | null;
  rating: number | null;
  maxRating: number | null;
  totalSolved: number;
  contribution?: number | null;
  friendOfCount?: number | null;
  registrationDateISO?: string | null;
  lastOnlineDateISO?: string | null;
  contestsCount: number;
  bestRank: number | null;
  bestGain: number | null;
  latestContest: RatingPoint | null;
  ratingHistory: RatingPoint[];
  ratingDistribution: RatingBucket[];
  topTags: TopicCount[];
  recentSubmissionsTruncated?: boolean;
  analyzedSubmissionCount?: number;
  dailySubmissionCounts: Record<string, number>;
}

export interface LeetCodeAnalytics {
  connected: boolean;
  handle: string | null;
  status: PlatformSyncStatus;
  errorMsg?: string | null;
  source: 'live' | 'cached_db' | 'missing' | 'error';
  avatar?: string | null;
  realName?: string | null;
  globalProfileRanking?: number | null;
  reputation?: number | null;
  contestRating: number | null;
  maxContestRating: number | null;
  attendedContestsCount: number;
  contestGlobalRanking: number | null;
  contestTotalParticipants: number | null;
  contestTopPercentage: number | null;
  contestBadge?: string | null;
  bestRank: number | null;
  bestGain: number | null;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  lcStreak: number | null;
  lcTotalActiveDays: number | null;
  latestContest: RatingPoint | null;
  ratingHistory: RatingPoint[];
  topTags: TopicCount[];
  dailySubmissionCounts: Record<string, number>;
}

export interface ProfileStandingRanks {
  totalParticipants: number;
  streakRank: number | null;
  lcRatingRank: number | null;
  cfRatingRank: number | null;
  totalSolvedRank: number | null;
}

export interface MentorshipMemberSummary {
  id: string;
  full_name: string;
  year: string | null;
  branch: string | null;
}

export interface MentorshipSummary {
  mentors: MentorshipMemberSummary[];
  menteesCount: number;
  mentees: MentorshipMemberSummary[];
}

export interface RecentProfileTask extends Task {
  formattedTitle: string;
  link: string;
}

export interface ProfileAnalyticsPayload {
  targetUser: UserProfile;
  statsSnapshot: UserStats | null;
  viewerPermissions: {
    isOwnProfile: boolean;
    canEdit: boolean;
    canViewTaskDetails: boolean;
    canViewMentorshipDetails: boolean;
  };
  ranks: ProfileStandingRanks | null;
  tasks: TaskAnalyticsSummary;
  recentTasks: RecentProfileTask[];
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
  mentorship: MentorshipSummary;
  syncedAt: string;
  fromCache?: boolean;
}

const PLATFORMS_ORDER: Platform[] = ['LeetCode', 'Codeforces', 'CSES', 'YouTube'];

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Formats a problem link matching dashboard conventions without pulling React/client code.
 */
export function getProfileTaskLink(task: { platform: string; problem_slug_or_id: string }): string {
  const cleanId = (task.problem_slug_or_id || '').replace(/::year:.*$/, '');
  if (task.platform === 'LeetCode') {
    return `https://leetcode.com/problems/${cleanId}`;
  }
  if (task.platform === 'Codeforces') {
    const match = cleanId.match(/^(\d+)([A-Za-z]\d*)$/);
    if (match) {
      return `https://codeforces.com/problemset/problem/${match[1]}/${match[2]}`;
    }
    if (cleanId.includes('/')) {
      const parts = cleanId.split('/');
      return `https://codeforces.com/problemset/problem/${parts[0]}/${parts[1]}`;
    }
    return `https://codeforces.com/problemset/problem/${cleanId}`;
  }
  if (task.platform === 'YouTube') {
    return `https://www.youtube.com/watch?v=${cleanId}`;
  }
  if (task.platform === 'CSES') {
    return getCsesTaskUrl(cleanId);
  }
  return '#';
}

/**
 * Formats a task problem title cleanly across platforms.
 */
export function formatProfileTaskTitle(slugOrId: string, platform: string): string {
  const cleanSlug = (slugOrId || '').replace(/::year:.*$/, '');
  if (platform === 'LeetCode') {
    return cleanSlug
      .split('-')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  if (platform === 'YouTube') {
    return `Video: ${cleanSlug}`;
  }
  if (platform === 'CSES') {
    return formatCsesTaskTitle(cleanSlug);
  }
  return cleanSlug;
}

/**
 * Deduplicates task rows by (platform, problem_slug_or_id, assigned_date),
 * matching the dashboard table logic and preferring Completed over Pending.
 */
export function deduplicateTasks<T extends Pick<Task, 'platform' | 'problem_slug_or_id' | 'assigned_date' | 'status'>>(
  tasks: T[]
): T[] {
  const map = new Map<string, T>();
  for (const task of tasks) {
    const cleanSlug = (task.problem_slug_or_id || '').replace(/::year:.*$/, '');
    const key = `${task.platform}-${cleanSlug}-${task.assigned_date}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, task);
    } else if (existing.status !== 'Completed' && task.status === 'Completed') {
      map.set(key, task);
    }
  }
  return Array.from(map.values());
}

/**
 * Computes IST streak metrics from completion timestamps, mirroring syncEngine.ts.
 */
export function computeISTStreakFromDates(
  completedDates: string[],
  todayIST: string,
  existingMaxStreak = 0,
  existingLastSolveDate: string | null = null
): {
  currentStreak: number;
  maxStreak: number;
  lastSolveDate: string | null;
} {
  const uniqueDates = Array.from(
    new Set(completedDates.map((d) => toISTDateString(d)).filter(Boolean))
  )
    .sort()
    .reverse();

  if (uniqueDates.length === 0) {
    return {
      currentStreak: 0,
      maxStreak: existingMaxStreak || 0,
      lastSolveDate: existingLastSolveDate,
    };
  }

  const yesterdayIST = stepDateString(todayIST, -1);
  let currentStreak = 0;
  let checkDate: string | null =
    uniqueDates[0] === todayIST || uniqueDates[0] === yesterdayIST ? uniqueDates[0] : null;

  if (checkDate) {
    for (const d of uniqueDates) {
      if (d === checkDate) {
        currentStreak++;
        checkDate = stepDateString(checkDate, -1);
      } else if (d < checkDate) {
        break;
      }
    }
  }

  let bestHistoricalStreak = 0;
  let run = 0;
  let expectedDate: string | null = null;
  for (const d of uniqueDates) {
    if (expectedDate === null || d !== expectedDate) {
      run = 1;
    } else {
      run++;
    }
    if (run > bestHistoricalStreak) {
      bestHistoricalStreak = run;
    }
    expectedDate = stepDateString(d, -1);
  }

  return {
    currentStreak,
    maxStreak: Math.max(currentStreak, bestHistoricalStreak, existingMaxStreak || 0),
    lastSolveDate: uniqueDates[0],
  };
}

/**
 * Computes complete task completion, velocity, platform breakdown, and streak metrics.
 */
export function computeTaskAnalytics(
  rawTasks: Task[],
  todayIST: string,
  existingStats?: Pick<UserStats, 'max_streak' | 'last_solve_date'> | null
): TaskAnalyticsSummary {
  const tasks = deduplicateTasks(rawTasks);
  const totalAssigned = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const completedCount = completedTasks.length;
  const pendingCount = Math.max(0, totalAssigned - completedCount);
  const completionRate = totalAssigned > 0 ? Math.round((completedCount / totalAssigned) * 100) : 0;

  const sevenDaysAgo = stepDateString(todayIST, -6);
  const thirtyDaysAgo = stepDateString(todayIST, -29);

  const dailyTaskCounts: Record<string, number> = {};
  const completedTimestamps: string[] = [];
  let completedToday = 0;
  let completedLast7Days = 0;
  let completedLast30Days = 0;

  for (const task of completedTasks) {
    if (task.completed_at) {
      completedTimestamps.push(task.completed_at);
      const istDate = toISTDateString(task.completed_at);
      if (istDate) {
        dailyTaskCounts[istDate] = (dailyTaskCounts[istDate] || 0) + 1;
        if (istDate === todayIST) completedToday++;
        if (istDate >= sevenDaysAgo && istDate <= todayIST) completedLast7Days++;
        if (istDate >= thirtyDaysAgo && istDate <= todayIST) completedLast30Days++;
      }
    }
  }

  const platformBuckets = new Map<Platform, { total: number; completed: number }>();
  for (const p of PLATFORMS_ORDER) {
    platformBuckets.set(p, { total: 0, completed: 0 });
  }
  for (const task of tasks) {
    const bucket = platformBuckets.get(task.platform) || { total: 0, completed: 0 };
    bucket.total += 1;
    if (task.status === 'Completed') bucket.completed += 1;
    platformBuckets.set(task.platform, bucket);
  }

  const byPlatform: PlatformTaskBreakdown[] = PLATFORMS_ORDER.map((platform) => {
    const bucket = platformBuckets.get(platform) || { total: 0, completed: 0 };
    const pending = Math.max(0, bucket.total - bucket.completed);
    return {
      platform,
      total: bucket.total,
      completed: bucket.completed,
      pending,
      completionRate: bucket.total > 0 ? Math.round((bucket.completed / bucket.total) * 100) : 0,
    };
  });

  const streak = computeISTStreakFromDates(
    completedTimestamps,
    todayIST,
    existingStats?.max_streak || 0,
    existingStats?.last_solve_date || null
  );

  return {
    totalAssigned,
    completedCount,
    pendingCount,
    completionRate,
    completedToday,
    completedLast7Days,
    completedLast30Days,
    activeTaskDays: Object.keys(dailyTaskCounts).length,
    solvedToday: (dailyTaskCounts[todayIST] || 0) > 0,
    currentStreak: streak.currentStreak,
    maxStreak: streak.maxStreak,
    lastSolveDate: streak.lastSolveDate,
    byPlatform,
    dailyTaskCounts,
  };
}

/**
 * Merges multiple YYYY-MM-DD -> count maps into a single combined activity map.
 */
export function mergeDailyCounts(
  ...maps: Array<Record<string, number> | undefined | null>
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const map of maps) {
    if (!map) continue;
    for (const [date, count] of Object.entries(map)) {
      if (count > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        merged[date] = (merged[date] || 0) + count;
      }
    }
  }
  return merged;
}

/**
 * Builds a Sunday-to-Saturday heatmap matrix covering `numWeeks` ending on the week containing `todayIST`.
 */
export function buildHeatmapGrid(
  dayCountsMap: Record<string, number>,
  todayIST: string,
  numWeeks = 26,
  ocdCountsMap?: Record<string, number>,
  externalCountsMap?: Record<string, number>
): HeatmapGridResult {
  const safeWeeks = Math.max(1, numWeeks);
  const parts = todayIST.split('-').map((n) => parseInt(n, 10));
  const todayUtc = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1));
  const todayWeekday = todayUtc.getUTCDay(); // 0=Sun..6=Sat

  const endSaturday = stepDateString(todayIST, 6 - todayWeekday);
  const startSunday = stepDateString(endSaturday, -(safeWeeks * 7 - 1));

  const rawDays: Array<{
    date: string;
    count: number;
    isFuture: boolean;
    isToday: boolean;
    ocdCount: number;
    externalCount: number;
  }> = [];

  let maxDayCount = 0;
  let totalCount = 0;
  let activeDays = 0;

  let cursor = startSunday;
  for (let i = 0; i < safeWeeks * 7; i++) {
    const isFuture = cursor > todayIST;
    const isToday = cursor === todayIST;
    const count = isFuture ? 0 : Math.max(0, dayCountsMap[cursor] || 0);
    const ocdCount = isFuture ? 0 : Math.max(0, ocdCountsMap?.[cursor] || 0);
    const externalCount = isFuture ? 0 : Math.max(0, externalCountsMap?.[cursor] || 0);

    if (!isFuture) {
      totalCount += count;
      if (count > 0) activeDays++;
      if (count > maxDayCount) maxDayCount = count;
    }

    rawDays.push({
      date: cursor,
      count,
      isFuture,
      isToday,
      ocdCount,
      externalCount,
    });
    cursor = stepDateString(cursor, 1);
  }

  const getLevel = (count: number): 0 | 1 | 2 | 3 | 4 => {
    if (count <= 0) return 0;
    if (maxDayCount <= 3) {
      if (count === 1) return 2;
      if (count === 2) return 3;
      return 4;
    }
    return Math.min(4, Math.max(1, Math.ceil((count / maxDayCount) * 4))) as 1 | 2 | 3 | 4;
  };

  const weeks: HeatmapDay[][] = [];
  const monthLabels: Array<{ label: string; weekIndex: number }> = [];
  let lastLabeledMonth = '';

  for (let w = 0; w < safeWeeks; w++) {
    const weekSlice = rawDays.slice(w * 7, w * 7 + 7).map((d) => ({
      date: d.date,
      count: d.count,
      level: d.isFuture ? (0 as const) : getLevel(d.count),
      isFuture: d.isFuture,
      isToday: d.isToday,
      ocdCount: d.ocdCount,
      externalCount: d.externalCount,
    }));
    weeks.push(weekSlice);

    // Label a month when its 1st day falls inside this week, or on the very first week
    const monthStartDay = weekSlice.find((d) => d.date.endsWith('-01')) || (w === 0 ? weekSlice[0] : null);
    if (monthStartDay) {
      const monthKey = monthStartDay.date.slice(0, 7);
      if (monthKey !== lastLabeledMonth) {
        const monthIdx = parseInt(monthStartDay.date.slice(5, 7), 10) - 1;
        const label = MONTH_SHORT_NAMES[monthIdx] || '';
        const prev = monthLabels[monthLabels.length - 1];
        // Avoid squishing two month labels right next to each other (e.g. week 0 + week 1)
        if (!prev || w - prev.weekIndex >= 2) {
          monthLabels.push({ label, weekIndex: w });
          lastLabeledMonth = monthKey;
        } else if (w === 1 && prev.weekIndex === 0) {
          monthLabels[monthLabels.length - 1] = { label, weekIndex: w };
          lastLabeledMonth = monthKey;
        }
      }
    }
  }

  return {
    weeks,
    monthLabels,
    totalCount,
    activeDays,
    maxDayCount,
  };
}

/**
 * Computes summary statistics from a chronologically sorted RatingPoint series.
 */
export function computeRatingSeriesStats(points: RatingPoint[]): RatingSeriesStats {
  if (!points || points.length === 0) {
    return {
      count: 0,
      currentRating: null,
      peakRating: null,
      peakContestName: null,
      peakDateISO: null,
      minRating: null,
      bestRank: null,
      bestRankContestName: null,
      bestGain: null,
      bestGainContestName: null,
      netDelta: null,
      lastDelta: null,
    };
  }

  const sorted = [...points].sort((a, b) => a.timestampMs - b.timestampMs);
  const first = sorted[0];
  const latest = sorted[sorted.length - 1];

  let peak = sorted[0];
  let min = sorted[0];
  let bestRankPoint: RatingPoint | null = null;
  let bestGainPoint: RatingPoint | null = null;

  for (const pt of sorted) {
    if (pt.newRating >= peak.newRating) peak = pt;
    if (pt.newRating <= min.newRating) min = pt;
    if (pt.rank && pt.rank > 0 && (!bestRankPoint || pt.rank < (bestRankPoint.rank || Infinity))) {
      bestRankPoint = pt;
    }
    if (pt.delta !== null && pt.delta !== undefined && (!bestGainPoint || pt.delta > (bestGainPoint.delta ?? -Infinity))) {
      bestGainPoint = pt;
    }
  }

  const startAnchor = first.oldRating ?? first.newRating;

  return {
    count: sorted.length,
    currentRating: latest.newRating,
    peakRating: peak.newRating,
    peakContestName: peak.contestName,
    peakDateISO: peak.dateISO,
    minRating: min.newRating,
    bestRank: bestRankPoint?.rank ?? null,
    bestRankContestName: bestRankPoint?.contestName ?? null,
    bestGain: bestGainPoint?.delta ?? null,
    bestGainContestName: bestGainPoint?.contestName ?? null,
    netDelta: sorted.length > 0 ? latest.newRating - startAnchor : null,
    lastDelta: latest.delta ?? null,
  };
}

/**
 * Parses LeetCode's JSON submissionCalendar string into an IST YYYY-MM-DD -> count dictionary.
 */
export function parseLeetCodeSubmissionCalendar(calendarRaw: string | null | undefined): Record<string, number> {
  if (!calendarRaw || typeof calendarRaw !== 'string') return {};
  try {
    const parsed = JSON.parse(calendarRaw);
    if (!parsed || typeof parsed !== 'object') return {};
    const counts: Record<string, number> = {};
    for (const [tsKey, val] of Object.entries(parsed)) {
      const sec = Number(tsKey);
      const count = Number(val);
      if (Number.isFinite(sec) && sec > 0 && Number.isFinite(count) && count > 0) {
        const istDate = toISTDateString(new Date(sec * 1000));
        if (istDate) {
          counts[istDate] = (counts[istDate] || 0) + count;
        }
      }
    }
    return counts;
  } catch {
    return {};
  }
}

const CF_RATING_BUCKETS: Array<{ bucket: string; minRating: number; maxRating: number; color: string }> = [
  { bucket: '800–1100', minRating: 0, maxRating: 1199, color: '#808080' },
  { bucket: '1200–1300', minRating: 1200, maxRating: 1399, color: '#22c55e' },
  { bucket: '1400–1500', minRating: 1400, maxRating: 1599, color: '#06b6d4' },
  { bucket: '1600–1800', minRating: 1600, maxRating: 1899, color: '#3b82f6' },
  { bucket: '1900–2000', minRating: 1900, maxRating: 2099, color: '#a855f7' },
  { bucket: '2100+', minRating: 2100, maxRating: 9999, color: '#f97316' },
];

/**
 * Deduplicates Codeforces AC submissions and aggregates difficulty buckets, top tags, and daily AC counts.
 */
export function analyzeCodeforcesSubmissions(submissions: any[]): {
  uniqueSolved: number;
  ratingDistribution: RatingBucket[];
  topTags: TopicCount[];
  dailySubmissionCounts: Record<string, number>;
} {
  const solvedMap = new Map<string, any>();
  const dailySubmissionCounts: Record<string, number> = {};

  for (const sub of submissions) {
    if (!sub || sub.verdict !== 'OK') continue;

    if (typeof sub.creationTimeSeconds === 'number' && sub.creationTimeSeconds > 0) {
      const istDate = toISTDateString(new Date(sub.creationTimeSeconds * 1000));
      if (istDate) {
        dailySubmissionCounts[istDate] = (dailySubmissionCounts[istDate] || 0) + 1;
      }
    }

    const key =
      sub.problem?.contestId && sub.problem?.index
        ? `${sub.problem.contestId}-${sub.problem.index}`
        : sub.problem?.problemsetName && sub.problem?.index
          ? `${sub.problem.problemsetName}-${sub.problem.index}`
          : sub.problem?.name || null;

    if (key && !solvedMap.has(key)) {
      solvedMap.set(key, sub.problem);
    }
  }

  const bucketCounts = CF_RATING_BUCKETS.map((b) => ({
    bucket: b.bucket,
    minRating: b.minRating,
    color: b.color,
    count: 0,
  }));

  const tagCounts = new Map<string, number>();

  for (const problem of Array.from(solvedMap.values())) {
    const rating = typeof problem?.rating === 'number' ? problem.rating : null;
    if (rating && rating > 0) {
      const idx = CF_RATING_BUCKETS.findIndex((b) => rating >= b.minRating && rating <= b.maxRating);
      if (idx !== -1) {
        bucketCounts[idx].count += 1;
      }
    }
    if (Array.isArray(problem?.tags)) {
      for (const tag of problem.tags) {
        if (typeof tag === 'string' && tag.trim()) {
          tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        }
      }
    }
  }

  const topTags: TopicCount[] = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => ({ tag, count }));

  return {
    uniqueSolved: solvedMap.size,
    ratingDistribution: bucketCounts,
    topTags,
    dailySubmissionCounts,
  };
}

/**
 * Merges Codeforces and LeetCode RatingPoints into reverse-chronological contest history.
 */
export function mergeContestHistory(
  cfPoints: RatingPoint[],
  lcPoints: RatingPoint[]
): RatingPoint[] {
  return [...(cfPoints || []), ...(lcPoints || [])].sort(
    (a, b) => b.timestampMs - a.timestampMs
  );
}

/**
 * Computes leaderboard ranks for targetUserId matching Dashboard leaderboard sorting.
 */
export function computeUserLeaderboardRanks(
  allUsers: Array<Pick<UserProfile, 'id' | 'role' | 'approval_status' | 'roll_number' | 'year'>>,
  statsRows: Array<Partial<UserStats> & { user_id: string }>,
  targetUserId: string
): ProfileStandingRanks | null {
  const eligibleUsers = allUsers.filter((u) => {
    if (u.role === 'admin' || u.approval_status === 'rejected') return false;
    const hasRoll = Boolean(u.roll_number && String(u.roll_number).trim() !== '');
    const hasYear = Boolean(u.year && String(u.year).trim() !== '');
    return hasRoll && hasYear;
  });

  if (!eligibleUsers.some((u) => u.id === targetUserId)) {
    return null;
  }

  const statsMap = new Map<string, Partial<UserStats>>();
  for (const s of statsRows) {
    statsMap.set(s.user_id, s);
  }

  const rows = eligibleUsers.map((u) => {
    const s = statsMap.get(u.id);
    return {
      user_id: u.id,
      current_streak: s?.current_streak || 0,
      lc_rating: s?.lc_rating || 0,
      cf_rating: s?.cf_rating || 0,
      total_solved: (s?.lc_total_solved || 0) + (s?.cf_total_solved || 0),
    };
  });

  const findRank = (
    sorted: typeof rows,
    metricGetter: (r: (typeof rows)[number]) => number
  ): number | null => {
    const idx = sorted.findIndex((r) => r.user_id === targetUserId);
    if (idx === -1) return null;
    return metricGetter(sorted[idx]) > 0 ? idx + 1 : null;
  };

  const byStreak = [...rows].sort((a, b) => b.current_streak - a.current_streak);
  const byLC = [...rows].sort((a, b) => b.lc_rating - a.lc_rating);
  const byCF = [...rows].sort((a, b) => b.cf_rating - a.cf_rating);
  const byTotalSolved = [...rows].sort((a, b) => b.total_solved - a.total_solved);

  return {
    totalParticipants: rows.length,
    streakRank: findRank(byStreak, (r) => r.current_streak),
    lcRatingRank: findRank(byLC, (r) => r.lc_rating),
    cfRatingRank: findRank(byCF, (r) => r.cf_rating),
    totalSolvedRank: findRank(byTotalSolved, (r) => r.total_solved),
  };
}

/**
 * Formats a YYYY-MM-DD or ISO date string cleanly for UI display.
 */
export function formatShortDateLabel(input: string | null | undefined): string {
  if (!input) return '—';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(input)
    ? new Date(`${input}T00:00:00Z`)
    : new Date(input);
  if (Number.isNaN(d.getTime())) return input;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(input) ? 'UTC' : 'Asia/Kolkata',
  });
}

/**
 * Returns today's IST date string (helper re-export for UI components).
 */
export function getProfileTodayIST(): string {
  return toISTDateString(new Date());
}

export function getProfileYesterdayIST(): string {
  return getDateOffsetIST(-1);
}

/**
 * Generates a monotone cubic Hermite spline SVG path (`line` and closed `area`)
 * over normalized coordinates so curves never overshoot sharp rating changes.
 */
export function buildSmoothSvgPath(
  coords: Array<{ x: number; y: number }>,
  baselineY: number
): { line: string; area: string } {
  if (!coords || coords.length === 0) {
    return { line: '', area: '' };
  }
  if (coords.length === 1) {
    const p = coords[0];
    return {
      line: `M ${p.x.toFixed(2)} ${p.y.toFixed(2)}`,
      area: '',
    };
  }
  if (coords.length === 2) {
    const [p0, p1] = coords;
    const line = `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
    const area = `${line} L ${p1.x.toFixed(2)} ${baselineY.toFixed(2)} L ${p0.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
    return { line, area };
  }

  const n = coords.length;
  const secants: number[] = new Array(n - 1).fill(0);
  for (let i = 0; i < n - 1; i++) {
    const dx = coords[i + 1].x - coords[i].x;
    secants[i] = dx > 1e-6 ? (coords[i + 1].y - coords[i].y) / dx : 0;
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = secants[0];
  tangents[n - 1] = secants[n - 2];

  for (let i = 1; i < n - 1; i++) {
    const d0 = secants[i - 1];
    const d1 = secants[i];
    if (d0 === 0 || d1 === 0 || d0 * d1 <= 0) {
      tangents[i] = 0;
    } else {
      // Weighted harmonic mean preserves strict monotonicity (Fritsch-Carlson)
      const dx0 = coords[i].x - coords[i - 1].x;
      const dx1 = coords[i + 1].x - coords[i].x;
      const w1 = 2 * dx1 + dx0;
      const w2 = dx1 + 2 * dx0;
      tangents[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
    }
  }

  const segments: string[] = [`M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`];
  for (let i = 0; i < n - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const dx = p1.x - p0.x;
    if (dx <= 1e-6) {
      segments.push(`L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`);
      continue;
    }
    const step = dx / 3;
    const cp1x = p0.x + step;
    const cp1y = p0.y + tangents[i] * step;
    const cp2x = p1.x - step;
    const cp2y = p1.y - tangents[i + 1] * step;
    segments.push(
      `C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
    );
  }

  const line = segments.join(' ');
  const first = coords[0];
  const last = coords[n - 1];
  const area = `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
  return { line, area };
}

