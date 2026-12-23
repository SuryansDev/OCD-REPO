import { NextRequest, NextResponse } from 'next/server';
import { cleanCodeforcesHandle, cleanLeetCodeHandle } from '@/lib/handles';
import type { PlatformSyncStatus } from '@/lib/types';
import {
  executeDailySync,
  fetchAllUserStats,
  rollOutDueTasks,
  syncAllUserStreaksIfStale,
  syncSingleUserStats,
  triggerDailySyncIfFirstVisitToday,
} from '@/lib/syncEngine';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { getTodayIST, stepDateString } from '@/lib/dateUtils';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { getViewer, isCronRequest } from '@/lib/server/viewer';
import { compareWeekly, computeWeeklyScores, getWeekStart, istMidnight } from '@/lib/weekly';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// ─── POST /api/leaderboard/sync ─────────────────────────────
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  let supabaseClient;
  let source = 'cron';
  let targetUserId: string | null = null;

  let requestBody: any = null;
  try {
    requestBody = await request.json();
  } catch {}

  targetUserId = requestBody?.userId || searchParams.get('userId');

  if (isCronRequest(request)) {
    supabaseClient = createAdminSupabaseClient();
  } else {
    const access = await getViewer(request);
    if ('denied' in access) return access.denied;
    const { profile: user, isAdmin, admin } = access.viewer;

    // Single user sync allowed for own profile or admin; full daily sync requires admin
    if (targetUserId) {
      if (targetUserId !== user.id && !isAdmin) {
        return NextResponse.json({ error: 'Admin only' }, { status: 403 });
      }
    } else {
      if (!isAdmin) {
        return NextResponse.json({ error: 'Admin only' }, { status: 403 });
      }
    }

    supabaseClient = admin;
    source = targetUserId ? 'single_user_sync' : 'admin_manual';
  }

  if (targetUserId) {
    const singleResult = await syncSingleUserStats(supabaseClient, targetUserId);
    return NextResponse.json(singleResult);
  }

  const result = await executeDailySync({
    supabaseClient,
    source,
    maxExecutionMs: 180_000,
    force: true,
  });

  return NextResponse.json(result);
}

// ─── Cache for latest platform contests ──────────────────────
let cachedLatestContests: any = null;
let cachedLatestContestsAt = 0;

// ─── LeetCode: fetch platform's latest finished contest ──────
async function fetchLatestLCContest() {
  try {
    const res = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://leetcode.com',
      },
      body: JSON.stringify({
        query: `
          query {
            allContests {
              title
              titleSlug
              startTime
              duration
            }
          }
        `,
      }),
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const contests = data?.data?.allContests;
    if (!Array.isArray(contests) || contests.length === 0) return null;
    const now = Math.floor(Date.now() / 1000);
    const finished = contests.filter((c: any) => (c.startTime + c.duration) <= now);
    if (finished.length === 0) return null;
    return {
      title: finished[0].title,
      titleSlug: finished[0].titleSlug,
      startTime: new Date(finished[0].startTime * 1000).toISOString(),
      duration: finished[0].duration,
    };
  } catch {
    return null;
  }
}

// ─── Codeforces: fetch platform's latest finished contest ───
async function fetchLatestCFContest() {
  try {
    const res = await fetch('https://codeforces.com/api/contest.list?gym=false', { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (data?.status !== 'OK' || !Array.isArray(data?.result)) return null;
    const finished = data.result
      .filter((c: any) => c.phase === 'FINISHED')
      .sort((a: any, b: any) => b.startTimeSeconds - a.startTimeSeconds);
    if (finished.length === 0) return null;
    const latest = finished[0];

    const sameRound = finished.filter((c: any) => Math.abs(c.startTimeSeconds - latest.startTimeSeconds) <= 3600);

    // Optimized: Do not fetch 30MB contest.ratingChanges JSON across the wire;
    // totalContestParticipants is not rendered in the UI.
    return {
      id: latest.id,
      name: latest.name,
      relatedNames: sameRound.map((c: any) => c.name),
      startTime: new Date(latest.startTimeSeconds * 1000).toISOString(),
      totalContestParticipants: null,
    };
  } catch {
    return null;
  }
}

async function getLatestContests() {
  const now = Date.now();
  // 15-minute in-memory cache for contest info (contests happen weekly)
  if (cachedLatestContests && (now - cachedLatestContestsAt < 15 * 60 * 1000)) {
    return cachedLatestContests;
  }
  try {
    const [lc, cf] = await Promise.all([
      fetchLatestLCContest(),
      fetchLatestCFContest(),
    ]);
    if (lc || cf) {
      cachedLatestContests = {
        lc: lc || cachedLatestContests?.lc,
        cf: cf || cachedLatestContests?.cf,
      };
      cachedLatestContestsAt = now;
    }
  } catch {
    // If external fetch fails, gracefully return stale cache if available
  }
  return cachedLatestContests || { lc: null, cf: null };
}

// ─── This week's scores, and last week's winners ────────────
async function getWeekly(adminClient: any) {
  const weekStart = getWeekStart(getTodayIST());
  const lastWeekStart = stepDateString(weekStart, -7);
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from('tasks')
      .select('assigned_to, platform, problem_slug_or_id, completed_at, created_at')
      .eq('status', 'Completed')
      .gte('completed_at', istMidnight(lastWeekStart).toISOString())
      .order('id', { ascending: true })
      .range(from, to)
  );
  return {
    current: computeWeeklyScores(rows, weekStart),
    last: computeWeeklyScores(rows, lastWeekStart),
    endsAt: istMidnight(stepDateString(weekStart, 7)).toISOString(),
  };
}

// ─── GET /api/leaderboard/sync — fetch leaderboard data ─────
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { isAdmin, isCommonMentor, admin: adminClient } = access.viewer;

  // 1. Automatically roll out any scheduled tasks that became due today or earlier in IST
  let rolledOut = 0;
  try {
    rolledOut = (await rollOutDueTasks(adminClient)).totalTasksCreated;
  } catch (err) {
    console.error('[Leaderboard API] Rollout check error:', err);
  }

  // 2. Fetch all non-admin users and existing stats (paginated)
  const { data: allUsers, error: usersError } = await adminClient
    .from('users')
    .select('id, full_name, email, year, branch, roll_number, cf_handle, lc_handle, role, approval_status, created_at')
    .neq('role', 'admin');

  if (usersError) {
    return NextResponse.json({ error: usersError.message }, { status: 500 });
  }

  let statsList = await fetchAllUserStats(adminClient);

  // 3. Synchronously keep ALL IST streaks accurate (~100ms, pure DB, zero external API calls)
  try {
    const streaksUpdated = await syncAllUserStreaksIfStale(adminClient, {
      preloadedUsers: allUsers || [],
      preloadedStats: statsList,
    });
    if (streaksUpdated) {
      statsList = await fetchAllUserStats(adminClient);
    }
  } catch (err) {
    console.error('[Leaderboard API] Streak refresh error:', err);
  }

  // 4. For non-serverless self-hosted runtimes, trigger daily platform sync if not run today
  try {
    await triggerDailySyncIfFirstVisitToday(adminClient);
  } catch (err) {
    console.error('[Leaderboard API] First visit daily sync trigger error:', err);
  }

  // Filter: Put everyone in leaderboard except the admins (already filtered above)
  // and the people who have not filled their profiles (must have valid roll_number and year).
  const eligibleUsers = (allUsers || []).filter((u: any) => {
    if (u.role === 'admin' || u.approval_status === 'rejected') return false;
    const hasRoll = Boolean(u.roll_number && String(u.roll_number).trim() !== '');
    const hasYear = Boolean(u.year && String(u.year).trim() !== '');
    return hasRoll && hasYear;
  });

  const statsMap = new Map<string, any>();
  (statsList || []).forEach((s: any) => {
    statsMap.set(s.user_id, s);
  });

  const [latestContests, weekly] = await Promise.all([
    getLatestContests(),
    getWeekly(adminClient).catch((err) => {
      console.error('[Leaderboard API] Weekly scores error:', err);
      return null;
    }),
  ]);

  // Classmates see names, years and handles. Emails and roll numbers are for staff only.
  const isStaff = isAdmin || isCommonMentor;
  const toPublicUser = (u: any) => ({
    id: u.id,
    full_name: u.full_name,
    year: u.year,
    branch: u.branch,
    cf_handle: u.cf_handle,
    lc_handle: u.lc_handle,
    role: u.role,
    ...(isStaff ? { email: u.email, roll_number: u.roll_number } : {}),
  });

  // Combine every eligible user with their stats (or zeros if not yet synced)
  const activeStats = eligibleUsers.map((u: any) => {
    const { lc_error_msg, cf_error_msg, ...stats } = statsMap.get(u.id) || {
      user_id: u.id,
      current_streak: 0,
      max_streak: 0,
      lc_status: 'unknown',
      cf_status: 'unknown',
      synced_at: null,
    };
    return {
      ...stats,
      ...(isStaff ? { lc_error_msg, cf_error_msg } : {}),
      week: weekly?.current.get(u.id) || null,
      user: toPublicUser(u),
    };
  });

  const lastWeekWinners = eligibleUsers
    .map((u: any) => ({ user_id: u.id, full_name: u.full_name, year: u.year, score: weekly?.last.get(u.id) }))
    .filter((w) => w.score)
    .sort((a, b) => compareWeekly(a.score, b.score))
    .slice(0, 3)
    .map(({ score, ...w }) => ({ ...w, solved: score!.solved }));


  const issues = !isStaff ? [] : activeStats
    .filter((s: any) => {
      const lcClean = cleanLeetCodeHandle(s.user?.lc_handle);
      const cfClean = cleanCodeforcesHandle(s.user?.cf_handle);
      return !lcClean || !cfClean || (s.lc_status && s.lc_status !== 'ok') || (s.cf_status && s.cf_status !== 'ok');
    })
    .map((s: any) => {
      const lcClean = cleanLeetCodeHandle(s.user?.lc_handle);
      const cfClean = cleanCodeforcesHandle(s.user?.cf_handle);
      return {
        user_id: s.user_id,
        full_name: s.user?.full_name,
        email: s.user?.email,
        year: s.user?.year,
        lc_handle: s.user?.lc_handle || '',
        lc_status: (s.lc_status || (!lcClean ? 'missing' : 'ok')) as PlatformSyncStatus,
        lc_error_msg: s.lc_error_msg || (!lcClean ? (s.user?.lc_handle ? 'Invalid / placeholder LeetCode handle' : 'Missing LeetCode handle') : null),
        cf_handle: s.user?.cf_handle || '',
        cf_status: (s.cf_status || (!cfClean ? 'missing' : 'ok')) as PlatformSyncStatus,
        cf_error_msg: s.cf_error_msg || (!cfClean ? (s.user?.cf_handle ? 'Invalid / placeholder Codeforces handle' : 'Missing Codeforces handle') : null),
      };
    });

  return NextResponse.json({
    stats: activeStats,
    issues,
    // Tells the dashboard to fetch its tasks again: this visit handed out new ones
    rolled_out: rolledOut,
    latest_contests: latestContests,
    week: { ends_at: weekly?.endsAt || null, last_winners: lastWeekWinners },
  }, {
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
