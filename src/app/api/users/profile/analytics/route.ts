import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { cleanCodeforcesHandle, cleanLeetCodeHandle } from '@/lib/handles';
import { getTodayIST } from '@/lib/dateUtils';
import { fetchAllUserStats } from '@/lib/syncEngine';
import {
  analyzeCodeforcesSubmissions,
  computeRatingSeriesStats,
  computeTaskAnalytics,
  computeUserLeaderboardRanks,
  formatProfileTaskTitle,
  getProfileTaskLink,
  parseLeetCodeSubmissionCalendar,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
  type MentorshipMemberSummary,
  type ProfileAnalyticsPayload,
  type RatingPoint,
} from '@/lib/profileAnalytics';
import {
  getCachedExternalAnalytics,
  getHandleSignature,
  setCachedExternalAnalytics,
} from '@/lib/profileAnalyticsCache';
import type { Task, UserProfile, UserStats } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

function createRouteHandlerClient(request: NextRequest) {
  const cookieStore = request.cookies;
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder',
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value }) => {
              cookieStore.set(name, value);
            });
          } catch {}
        },
      },
    }
  );
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function buildFallbackCFContest(stats: UserStats | null): RatingPoint | null {
  if (!stats?.cf_latest_contest_name) return null;
  const ts = stats.cf_latest_contest_date ? new Date(stats.cf_latest_contest_date).getTime() : 0;
  return {
    id: `cf-cached-${ts}`,
    platform: 'Codeforces',
    contestName: stats.cf_latest_contest_name,
    dateISO: stats.cf_latest_contest_date || new Date(0).toISOString(),
    timestampMs: Number.isFinite(ts) ? ts : 0,
    rank: stats.cf_latest_contest_rank ?? null,
    oldRating: null,
    newRating: stats.cf_latest_contest_rating ?? stats.cf_rating ?? 0,
    delta: null,
  };
}

function buildFallbackLCContest(stats: UserStats | null): RatingPoint | null {
  if (!stats?.lc_latest_contest_name) return null;
  const ts = stats.lc_latest_contest_date ? new Date(stats.lc_latest_contest_date).getTime() : 0;
  return {
    id: `lc-cached-${ts}`,
    platform: 'LeetCode',
    contestName: stats.lc_latest_contest_name,
    dateISO: stats.lc_latest_contest_date || new Date(0).toISOString(),
    timestampMs: Number.isFinite(ts) ? ts : 0,
    rank: stats.lc_latest_contest_rank ?? null,
    oldRating: null,
    newRating: Math.round(stats.lc_latest_contest_rating ?? stats.lc_rating ?? 0),
    delta: null,
    problemsSolved: stats.lc_latest_contest_solved ?? null,
  };
}

async function fetchCFJson(url: string, timeoutMs = 8000): Promise<{ ok: boolean; status: number; json: any; error?: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 550));
      }
      const res = await fetchWithTimeout(
        url,
        { headers: DEFAULT_HEADERS, cache: 'no-store' },
        timeoutMs
      );
      const json = await res.json().catch(() => null);
      if (json?.comment && String(json.comment).toLowerCase().includes('limit') && attempt === 0) {
        continue;
      }
      return { ok: res.ok, status: res.status, json };
    } catch (err: any) {
      if (attempt === 1) {
        return {
          ok: false,
          status: 0,
          json: null,
          error: err?.name === 'AbortError' ? 'Codeforces API timed out' : err?.message || 'Failed to query Codeforces',
        };
      }
    }
  }
  return { ok: false, status: 0, json: null, error: 'Codeforces API request failed' };
}

async function fetchCodeforcesAnalytics(
  rawHandle: string | null | undefined,
  statsRow: UserStats | null
): Promise<CodeforcesAnalytics> {
  const handle = cleanCodeforcesHandle(rawHandle);
  if (!handle) {
    return {
      connected: false,
      handle: null,
      status: 'missing',
      errorMsg: rawHandle ? 'Placeholder or invalid Codeforces handle' : 'No Codeforces handle configured',
      source: 'missing',
      rating: null,
      maxRating: null,
      totalSolved: 0,
      contestsCount: 0,
      bestRank: null,
      bestGain: null,
      latestContest: null,
      ratingHistory: [],
      ratingDistribution: [],
      topTags: [],
      dailySubmissionCounts: {},
    };
  }

  // Run Codeforces API calls sequentially with small spacing to respect CF ~5 req/s rate limit
  let infoData: any = null;
  let infoError: string | null = null;
  let notFound = false;

  const infoRes = await fetchCFJson(
    `https://codeforces.com/api/user.info?handles=${encodeURIComponent(handle)}`,
    8000
  );
  if (infoRes.ok && infoRes.json?.status === 'OK' && Array.isArray(infoRes.json?.result) && infoRes.json.result[0]) {
    infoData = infoRes.json.result[0];
  } else {
    const comment = infoRes.json?.comment || infoRes.error || `Codeforces responded with HTTP ${infoRes.status || 'error'}`;
    infoError = comment;
    if (String(comment).toLowerCase().includes('not found')) {
      notFound = true;
    }
  }

  if (notFound) {
    return {
      connected: true,
      handle,
      status: 'private_or_not_found',
      errorMsg: infoError || 'Codeforces handle not found',
      source: 'error',
      rating: statsRow?.cf_rating ?? null,
      maxRating: statsRow?.cf_max_rating ?? null,
      totalSolved: statsRow?.cf_total_solved ?? 0,
      contestsCount: 0,
      bestRank: null,
      bestGain: null,
      latestContest: buildFallbackCFContest(statsRow),
      ratingHistory: [],
      ratingDistribution: [],
      topTags: [],
      dailySubmissionCounts: {},
    };
  }

  await new Promise((r) => setTimeout(r, 240));

  let ratingHistory: RatingPoint[] = [];
  const ratingRes = await fetchCFJson(
    `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(handle)}`,
    8000
  );
  if (ratingRes.ok && ratingRes.json?.status === 'OK' && Array.isArray(ratingRes.json?.result)) {
    ratingHistory = ratingRes.json.result.map((c: any) => ({
      id: `cf-${c.contestId}-${c.ratingUpdateTimeSeconds}`,
      platform: 'Codeforces' as const,
      contestName: c.contestName,
      contestUrl: `https://codeforces.com/contest/${c.contestId}`,
      dateISO: new Date(c.ratingUpdateTimeSeconds * 1000).toISOString(),
      timestampMs: c.ratingUpdateTimeSeconds * 1000,
      rank: typeof c.rank === 'number' ? c.rank : null,
      oldRating: typeof c.oldRating === 'number' ? c.oldRating : null,
      newRating: typeof c.newRating === 'number' ? c.newRating : 0,
      delta:
        typeof c.newRating === 'number' && typeof c.oldRating === 'number'
          ? c.newRating - c.oldRating
          : null,
    }));
  }

  await new Promise((r) => setTimeout(r, 240));

  const CF_SUBMISSION_FETCH_CAP = 3000;
  let submissions: any[] | null = null;
  const statusRes = await fetchCFJson(
    `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=${CF_SUBMISSION_FETCH_CAP}`,
    11000
  );
  if (statusRes.ok && statusRes.json?.status === 'OK' && Array.isArray(statusRes.json?.result)) {
    submissions = statusRes.json.result;
  }

  const subAnalysis = submissions
    ? analyzeCodeforcesSubmissions(submissions)
    : { uniqueSolved: 0, ratingDistribution: [], topTags: [], dailySubmissionCounts: {} };

  const truncated = Boolean(submissions && submissions.length >= CF_SUBMISSION_FETCH_CAP);
  const seriesStats = computeRatingSeriesStats(ratingHistory);

  const rating = infoData?.rating ?? seriesStats.currentRating ?? (statsRow?.cf_rating || null);
  const maxRating = infoData?.maxRating ?? seriesStats.peakRating ?? (statsRow?.cf_max_rating || null);
  const totalSolved = submissions
    ? truncated && (statsRow?.cf_total_solved || 0) > subAnalysis.uniqueSolved
      ? statsRow!.cf_total_solved!
      : subAnalysis.uniqueSolved
    : statsRow?.cf_total_solved || 0;

  const hasAnyLive = Boolean(infoData || ratingHistory.length > 0 || submissions !== null);
  const fallbackContest = buildFallbackCFContest(statsRow);
  const latestContest =
    ratingHistory.length > 0 ? ratingHistory[ratingHistory.length - 1] : fallbackContest;

  return {
    connected: true,
    handle: infoData?.handle || handle,
    status: hasAnyLive ? 'ok' : statsRow?.cf_status || 'error',
    errorMsg: hasAnyLive ? null : infoError || statsRow?.cf_error_msg || 'Could not reach Codeforces API',
    source: hasAnyLive ? 'live' : statsRow ? 'cached_db' : 'error',
    avatar: infoData?.titlePhoto || infoData?.avatar || null,
    rankTitle: infoData?.rank || null,
    maxRankTitle: infoData?.maxRank || null,
    rating: rating && rating > 0 ? rating : null,
    maxRating: maxRating && maxRating > 0 ? maxRating : null,
    totalSolved,
    contribution: typeof infoData?.contribution === 'number' ? infoData.contribution : null,
    friendOfCount: typeof infoData?.friendOfCount === 'number' ? infoData.friendOfCount : null,
    registrationDateISO: infoData?.registrationTimeSeconds
      ? new Date(infoData.registrationTimeSeconds * 1000).toISOString()
      : null,
    lastOnlineDateISO: infoData?.lastOnlineTimeSeconds
      ? new Date(infoData.lastOnlineTimeSeconds * 1000).toISOString()
      : null,
    contestsCount: ratingHistory.length,
    bestRank: seriesStats.bestRank,
    bestGain: seriesStats.bestGain,
    latestContest,
    ratingHistory,
    ratingDistribution: subAnalysis.ratingDistribution,
    topTags: subAnalysis.topTags,
    recentSubmissionsTruncated: truncated,
    analyzedSubmissionCount: submissions ? submissions.length : 0,
    dailySubmissionCounts: subAnalysis.dailySubmissionCounts,
  };
}

function toLeetCodeContestSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function fetchLeetCodeAnalytics(
  rawHandle: string | null | undefined,
  statsRow: UserStats | null
): Promise<LeetCodeAnalytics> {
  const handle = cleanLeetCodeHandle(rawHandle);
  if (!handle) {
    return {
      connected: false,
      handle: null,
      status: 'missing',
      errorMsg: rawHandle ? 'Placeholder or invalid LeetCode handle' : 'No LeetCode handle configured',
      source: 'missing',
      contestRating: null,
      maxContestRating: null,
      attendedContestsCount: 0,
      contestGlobalRanking: null,
      contestTotalParticipants: null,
      contestTopPercentage: null,
      bestRank: null,
      bestGain: null,
      totalSolved: 0,
      easySolved: 0,
      mediumSolved: 0,
      hardSolved: 0,
      lcStreak: null,
      lcTotalActiveDays: null,
      latestContest: null,
      ratingHistory: [],
      topTags: [],
      dailySubmissionCounts: {},
    };
  }

  const headers = {
    'Content-Type': 'application/json',
    ...DEFAULT_HEADERS,
    Referer: 'https://leetcode.com',
  };

  // Run proven core query and optional enrichment query in parallel so schema differences in optional fields never fail core stats
  const corePromise = fetchWithTimeout(
    'https://leetcode.com/graphql',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: `
          query getUserCore($username: String!) {
            matchedUser(username: $username) {
              submitStats: submitStatsGlobal {
                acSubmissionNum {
                  difficulty
                  count
                }
              }
            }
            userContestRanking(username: $username) {
              rating
              attendedContestsCount
              globalRanking
            }
            userContestRankingHistory(username: $username) {
              attended
              problemsSolved
              totalProblems
              rating
              ranking
              contest {
                title
                startTime
              }
            }
          }
        `,
        variables: { username: handle },
      }),
      cache: 'no-store',
    },
    8000
  )
    .then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) }))
    .catch((err: any) => ({
      ok: false,
      status: 0,
      json: null,
      error: err?.name === 'AbortError' ? 'LeetCode API timed out' : err?.message || 'Network error',
    }));

  const enrichPromise = fetchWithTimeout(
    'https://leetcode.com/graphql',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: `
          query getUserEnrich($username: String!) {
            matchedUser(username: $username) {
              profile {
                realName
                userAvatar
                ranking
                reputation
              }
              userCalendar {
                streak
                totalActiveDays
                submissionCalendar
              }
              tagProblemCounts {
                fundamental {
                  tagName
                  problemsSolved
                }
                intermediate {
                  tagName
                  problemsSolved
                }
                advanced {
                  tagName
                  problemsSolved
                }
              }
            }
            userContestRanking(username: $username) {
              totalParticipants
              topPercentage
              badge {
                name
              }
            }
            userContestRankingHistory(username: $username) {
              attended
              finishTimeInSeconds
              trendDirection
              contest {
                title
                startTime
              }
            }
          }
        `,
        variables: { username: handle },
      }),
      cache: 'no-store',
    },
    8000
  )
    .then(async (r) => (r.ok ? await r.json().catch(() => null) : null))
    .catch(() => null);

  const [coreRes, enrichJson] = await Promise.all([corePromise, enrichPromise]);

  const coreData = coreRes.json?.data;
  if (!coreRes.ok || !coreData?.matchedUser) {
    const isPrivateOrMissing = Boolean(coreRes.ok && coreRes.json && !coreData?.matchedUser);
    const errMsg =
      coreRes.json?.errors?.[0]?.message ||
      (coreRes as any).error ||
      (isPrivateOrMissing
        ? 'LeetCode profile is private or username does not exist'
        : `LeetCode API responded with HTTP ${coreRes.status || 'error'}`);

    return {
      connected: true,
      handle,
      status: isPrivateOrMissing ? 'private_or_not_found' : statsRow?.lc_status || 'error',
      errorMsg: errMsg,
      source: statsRow && !isPrivateOrMissing ? 'cached_db' : 'error',
      contestRating: statsRow?.lc_rating ? Math.round(statsRow.lc_rating) : null,
      maxContestRating: statsRow?.lc_rating ? Math.round(statsRow.lc_rating) : null,
      attendedContestsCount: 0,
      contestGlobalRanking: null,
      contestTotalParticipants: null,
      contestTopPercentage: null,
      bestRank: null,
      bestGain: null,
      totalSolved: statsRow?.lc_total_solved || 0,
      easySolved: 0,
      mediumSolved: 0,
      hardSolved: 0,
      lcStreak: null,
      lcTotalActiveDays: null,
      latestContest: buildFallbackLCContest(statsRow),
      ratingHistory: [],
      topTags: [],
      dailySubmissionCounts: {},
    };
  }

  const acList = coreData.matchedUser.submitStats?.acSubmissionNum || [];
  const getCount = (diff: string) =>
    Number(acList.find((item: any) => item.difficulty === diff)?.count || 0);

  const totalSolved = getCount('All');
  const easySolved = getCount('Easy');
  const mediumSolved = getCount('Medium');
  const hardSolved = getCount('Hard');

  // Merge enrichment metadata if available
  const enrichUser = enrichJson?.data?.matchedUser;
  const enrichHistory = enrichJson?.data?.userContestRankingHistory;
  const enrichMetaMap = new Map<string, { finishTimeInSeconds?: number; trendDirection?: string }>();
  if (Array.isArray(enrichHistory)) {
    for (const item of enrichHistory) {
      if (item?.attended && item?.contest?.title && item?.contest?.startTime) {
        enrichMetaMap.set(`${item.contest.title}-${item.contest.startTime}`, {
          finishTimeInSeconds: item.finishTimeInSeconds,
          trendDirection: item.trendDirection,
        });
      }
    }
  }

  const rawAttended = Array.isArray(coreData.userContestRankingHistory)
    ? coreData.userContestRankingHistory
        .filter((c: any) => c?.attended && c?.contest?.startTime && typeof c?.rating === 'number')
        .sort((a: any, b: any) => a.contest.startTime - b.contest.startTime)
    : [];

  const ratingHistory: RatingPoint[] = rawAttended.map((c: any, idx: number) => {
    const newRating = Math.round(c.rating);
    const prevRating = idx > 0 ? Math.round(rawAttended[idx - 1].rating) : null;
    const title = c.contest?.title || 'LeetCode Contest';
    const meta = enrichMetaMap.get(`${title}-${c.contest.startTime}`);

    return {
      id: `lc-${c.contest.startTime}-${toLeetCodeContestSlug(title)}`,
      platform: 'LeetCode' as const,
      contestName: title,
      contestUrl: `https://leetcode.com/contest/${toLeetCodeContestSlug(title)}/`,
      dateISO: new Date(c.contest.startTime * 1000).toISOString(),
      timestampMs: c.contest.startTime * 1000,
      rank: typeof c.ranking === 'number' && c.ranking > 0 ? c.ranking : null,
      oldRating: prevRating,
      newRating,
      delta: prevRating !== null ? newRating - prevRating : null,
      problemsSolved: typeof c.problemsSolved === 'number' ? c.problemsSolved : null,
      totalProblems: typeof c.totalProblems === 'number' ? c.totalProblems : null,
      finishTimeSeconds: typeof meta?.finishTimeInSeconds === 'number' ? meta.finishTimeInSeconds : null,
      trendDirection: meta?.trendDirection || null,
    };
  });

  const seriesStats = computeRatingSeriesStats(ratingHistory);
  const ranking = coreData.userContestRanking;
  const enrichRanking = enrichJson?.data?.userContestRanking;

  const contestRating = ranking?.rating
    ? Math.round(ranking.rating)
    : seriesStats.currentRating ?? (statsRow?.lc_rating ? Math.round(statsRow.lc_rating) : null);

  // Aggregate topic tags
  const tagMap = new Map<string, number>();
  const tagGroups = enrichUser?.tagProblemCounts;
  if (tagGroups) {
    for (const groupKey of ['fundamental', 'intermediate', 'advanced'] as const) {
      const items = tagGroups[groupKey];
      if (Array.isArray(items)) {
        for (const item of items) {
          if (item?.tagName && typeof item?.problemsSolved === 'number' && item.problemsSolved > 0) {
            tagMap.set(item.tagName, Math.max(tagMap.get(item.tagName) || 0, item.problemsSolved));
          }
        }
      }
    }
  }
  const topTags = Array.from(tagMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => ({ tag, count }));

  const dailySubmissionCounts = parseLeetCodeSubmissionCalendar(
    enrichUser?.userCalendar?.submissionCalendar
  );

  const latestContest =
    ratingHistory.length > 0
      ? ratingHistory[ratingHistory.length - 1]
      : buildFallbackLCContest(statsRow);

  return {
    connected: true,
    handle,
    status: 'ok',
    errorMsg: null,
    source: 'live',
    avatar: enrichUser?.profile?.userAvatar || null,
    realName: enrichUser?.profile?.realName || null,
    globalProfileRanking:
      typeof enrichUser?.profile?.ranking === 'number' && enrichUser.profile.ranking > 0
        ? enrichUser.profile.ranking
        : null,
    reputation: typeof enrichUser?.profile?.reputation === 'number' ? enrichUser.profile.reputation : null,
    contestRating,
    maxContestRating: seriesStats.peakRating ?? contestRating,
    attendedContestsCount: ranking?.attendedContestsCount ?? ratingHistory.length,
    contestGlobalRanking: ranking?.globalRanking ?? null,
    contestTotalParticipants: enrichRanking?.totalParticipants ?? null,
    contestTopPercentage:
      typeof enrichRanking?.topPercentage === 'number' ? enrichRanking.topPercentage : null,
    contestBadge: enrichRanking?.badge?.name || null,
    bestRank: seriesStats.bestRank,
    bestGain: seriesStats.bestGain,
    totalSolved,
    easySolved,
    mediumSolved,
    hardSolved,
    lcStreak: typeof enrichUser?.userCalendar?.streak === 'number' ? enrichUser.userCalendar.streak : null,
    lcTotalActiveDays:
      typeof enrichUser?.userCalendar?.totalActiveDays === 'number'
        ? enrichUser.userCalendar.totalActiveDays
        : null,
    latestContest,
    ratingHistory,
    topTags,
    dailySubmissionCounts,
  };
}

async function fetchUserTasksPaginated(adminClient: any, userId: string): Promise<Task[]> {
  const PAGE_SIZE = 1000;
  const allRows: Task[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await adminClient
      .from('tasks')
      .select('*')
      .eq('assigned_to', userId)
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error || !data) break;
    allRows.push(...(data as Task[]));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return allRows;
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createRouteHandlerClient(request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get('userId') || user.id;
    const forceRefresh = searchParams.get('refresh') === 'true';

    const adminClient = createAdminSupabaseClient();

    // Fetch viewer role + target user + target stats + target tasks + mentorships + leaderboard snapshot in parallel
    const [
      viewerRes,
      targetRes,
      targetStatsRes,
      targetTasks,
      allUsersRes,
      allStatsList,
      asMenteeRes,
      asMentorRes,
    ] = await Promise.all([
      adminClient.from('users').select('id, role').eq('id', user.id).single(),
      adminClient.from('users').select('*').eq('id', requestedUserId).maybeSingle(),
      adminClient.from('user_stats').select('*').eq('user_id', requestedUserId).maybeSingle(),
      fetchUserTasksPaginated(adminClient, requestedUserId),
      adminClient
        .from('users')
        .select('id, role, approval_status, roll_number, year')
        .neq('role', 'admin'),
      fetchAllUserStats(adminClient),
      adminClient
        .from('mentorships')
        .select('mentor:users!mentorships_mentor_id_fkey(id, full_name, year, branch)')
        .eq('mentee_id', requestedUserId),
      adminClient
        .from('mentorships')
        .select('mentee:users!mentorships_mentee_id_fkey(id, full_name, year, branch)')
        .eq('mentor_id', requestedUserId),
    ]);

    const targetUser = targetRes.data as UserProfile | null;
    if (!targetUser) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
    }

    const viewerRole = viewerRes.data?.role || 'user';
    const isOwnProfile = targetUser.id === user.id;
    const isAdmin = viewerRole === 'admin';
    const isCommonMentor = viewerRole === 'common_mentor';

    const mentorsList: MentorshipMemberSummary[] = (asMenteeRes.data || [])
      .map((r: any) => r.mentor)
      .filter(Boolean);
    const menteesList: MentorshipMemberSummary[] = (asMentorRes.data || [])
      .map((r: any) => r.mentee)
      .filter(Boolean);

    const isMentorOfTarget = mentorsList.some((m) => m.id === user.id);
    const isMenteeOfTarget = menteesList.some((m) => m.id === user.id);

    const canViewTaskDetails = isOwnProfile || isAdmin || isCommonMentor || isMentorOfTarget;
    const canViewMentorshipDetails =
      isOwnProfile || isAdmin || isCommonMentor || isMentorOfTarget || isMenteeOfTarget;

    const statsSnapshot = (targetStatsRes.data as UserStats | null) || null;
    const todayIST = getTodayIST();
    const taskAnalytics = computeTaskAnalytics(targetTasks, todayIST, statsSnapshot);

    const recentTasks = canViewTaskDetails
      ? [...targetTasks]
          .sort(
            (a, b) =>
              new Date(b.completed_at || b.created_at || b.assigned_date).getTime() -
              new Date(a.completed_at || a.created_at || a.assigned_date).getTime()
          )
          .slice(0, 20)
          .map((t) => ({
            ...t,
            formattedTitle: formatProfileTaskTitle(t.problem_slug_or_id, t.platform),
            link: getProfileTaskLink(t),
          }))
      : [];

    const ranks = computeUserLeaderboardRanks(
      (allUsersRes.data || []) as any[],
      allStatsList || [],
      targetUser.id
    );

    const handleSig = getHandleSignature(targetUser.cf_handle, targetUser.lc_handle);
    let externalBundle = forceRefresh
      ? null
      : getCachedExternalAnalytics(targetUser.id, handleSig);
    let fromCache = Boolean(externalBundle);

    if (!externalBundle) {
      const [codeforces, leetcode] = await Promise.all([
        fetchCodeforcesAnalytics(targetUser.cf_handle, statsSnapshot),
        fetchLeetCodeAnalytics(targetUser.lc_handle, statsSnapshot),
      ]);
      externalBundle = {
        codeforces,
        leetcode,
        fetchedAt: new Date().toISOString(),
      };
      setCachedExternalAnalytics(targetUser.id, handleSig, externalBundle);
      fromCache = false;
    }

    const payload: ProfileAnalyticsPayload = {
      targetUser,
      statsSnapshot,
      viewerPermissions: {
        isOwnProfile,
        canEdit: isOwnProfile || isAdmin,
        canViewTaskDetails,
        canViewMentorshipDetails,
      },
      ranks,
      tasks: taskAnalytics,
      recentTasks,
      codeforces: externalBundle.codeforces,
      leetcode: externalBundle.leetcode,
      mentorship: {
        mentors: canViewMentorshipDetails ? mentorsList : [],
        menteesCount: menteesList.length,
        mentees: canViewMentorshipDetails ? menteesList : [],
      },
      syncedAt: externalBundle.fetchedAt,
      fromCache,
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error('[Profile Analytics API] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to load profile analytics' },
      { status: 500 }
    );
  }
}
