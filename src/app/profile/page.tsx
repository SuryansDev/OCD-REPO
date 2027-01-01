'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';
import { useEntrance } from '@/components/motion/useEntrance';
import Navbar from '@/components/Navbar';
import ContestShowcase from '@/components/profile/ContestShowcase';
import OverviewTab from '@/components/profile/OverviewTab';
import PersonalTab, { type HandleFields } from '@/components/profile/PersonalTab';
import PreferencesTab from '@/components/profile/PreferencesTab';
import ProblemSolvingBreakdown from '@/components/profile/ProblemSolvingBreakdown';
import ProfileHero from '@/components/profile/ProfileHero';
import ProfileSkeleton, { PanelsSkeleton } from '@/components/profile/ProfileSkeleton';
import ProfileTabs, { PROFILE_TABS, TAB_LABELS, type ProfileTab } from '@/components/profile/ProfileTabs';
import styles from '@/components/profile/profilePage.module.css';
import TasksAnalyticsCard from '@/components/profile/TasksAnalyticsCard';
import { getRatings } from '@/components/profile/ui/tier';
import { useSpotlight } from '@/components/profile/ui/useSpotlight';
import { tierColor } from '@/components/profile/rating/scale';
import { toast } from '@/components/Toast';
import { editsAfterSave, isHandleEdited, mergeProfile } from '@/components/profile/profileState';
import { clearDashboardCache, getDashboardCache, updateCachedProfile } from '@/lib/dashboardCache';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle } from '@/lib/handles';
import { hasAtCoderField } from '@/lib/judge';
import { getPageCache, setPageCache } from '@/lib/pageCache';
import { getProfileTodayIST, type ProfileAnalyticsPayload } from '@/lib/profileAnalytics';
import { getLeaderboardTier, useRatingColorPreference } from '@/lib/ratingColors';
import { checkSignedIn } from '@/lib/signedInUser';
import { createClient } from '@/lib/supabase/client';
import type { UserProfile } from '@/lib/types';

interface CachedProfile {
  profile: UserProfile;
  analytics: ProfileAnalyticsPayload | null;
}

const PAGE = 'profile min-h-screen bg-surface-50 dark:bg-surface-950 pb-16 overflow-x-clip transition-colors duration-150';

const VIEWER_KEY = 'profile:viewer';
const profileKey = (id: string) => `profile:${id}`;

const parseTab = (value: string | null): ProfileTab =>
  PROFILE_TABS.includes(value as ProfileTab) ? (value as ProfileTab) : 'overview';

/** Keeps the parts that did not change, so a quiet refresh does not redraw charts that are the same. */
function keepUnchanged(now: ProfileAnalyticsPayload | null, next: ProfileAnalyticsPayload): ProfileAnalyticsPayload {
  if (!now) return next;
  const merged: any = { ...next };
  for (const key of Object.keys(next) as (keyof ProfileAnalyticsPayload)[]) {
    if (JSON.stringify(now[key]) === JSON.stringify(next[key])) merged[key] = now[key];
  }
  return merged;
}

function ProfileContent({ targetUserId }: { targetUserId: string | null }) {
  // What this page showed last time, if anything
  const [cached] = useState(() => {
    const viewer = getPageCache<UserProfile>(VIEWER_KEY);
    const id = targetUserId || viewer?.id;
    const entry = viewer && id ? getPageCache<CachedProfile>(profileKey(id)) : null;
    return { viewer, profile: entry?.profile || null, analytics: entry?.analytics || null };
  });

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(cached.viewer);
  const [profile, setProfile] = useState<UserProfile | null>(cached.profile);
  const [analytics, setAnalytics] = useState<ProfileAnalyticsPayload | null>(cached.analytics);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Only what the user typed, so fresh data arriving in the background never overwrites it
  const [edits, setEdits] = useState<Partial<HandleFields>>({});

  const [showRatingColors, setShowRatingColors] = useRatingColorPreference();

  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createClient(), []);
  const todayIST = getProfileTodayIST();

  const loading = !profile || !currentUser;
  const isOwnProfile = profile && currentUser ? currentUser.id === profile.id : !targetUserId;
  const isAdmin = currentUser?.role === 'admin';
  const canEdit = isOwnProfile || isAdmin;
  const entrance = useEntrance(!loading);

  // ── Tabs ──
  const [{ tab: activeTab, from }, setTab] = useState<{ tab: ProfileTab; from: 'left' | 'right' | null }>(() => ({
    tab: parseTab(searchParams.get('tab')),
    from: null,
  }));

  const showTab = useCallback((tab: ProfileTab) => {
    setTab((now) =>
      now.tab === tab ? now : { tab, from: PROFILE_TABS.indexOf(tab) > PROFILE_TABS.indexOf(now.tab) ? 'right' : 'left' }
    );
  }, []);

  const switchTab = useCallback(
    (tab: ProfileTab) => {
      showTab(tab);
      const url = new URL(window.location.href);
      if (tab === 'overview') url.searchParams.delete('tab');
      else url.searchParams.set('tab', tab);
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    },
    [showTab]
  );

  useEffect(() => showTab(parseTab(searchParams.get('tab'))), [searchParams, showTab]);

  // Preferences only exist on your own profile
  useEffect(() => {
    if (!loading && !isOwnProfile && activeTab === 'preferences') showTab('overview');
  }, [loading, isOwnProfile, activeTab, showTab]);

  // ── Data ──
  const latestRequest = useRef(0);

  /** An older answer never replaces a newer one: then it is `replaced`, and the newer one says how it went. */
  const fetchAnalytics = useCallback(async (profileId: string, forceRefresh = false): Promise<'ok' | 'failed' | 'replaced'> => {
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    if (forceRefresh) setRefreshingStats(true);
    else setAnalyticsLoading(true);
    setAnalyticsError(null);

    try {
      const res = await fetch(
        `/api/users/profile/analytics?userId=${encodeURIComponent(profileId)}${forceRefresh ? '&refresh=true' : ''}`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || 'Could not load profile analytics.');
      if (!isLatest()) return 'replaced';
      setAnalytics((now) => keepUnchanged(now, data));
      if (data.targetUser) setProfile((now) => mergeProfile(now, data.targetUser));
      return 'ok';
    } catch (err: any) {
      if (!isLatest()) return 'replaced';
      // A TypeError is the browser's own text for "no connection"
      setAnalyticsError(err instanceof TypeError || !err?.message ? 'Could not reach the server. Please try again.' : err.message);
      return 'failed';
    } finally {
      if (isLatest()) {
        setAnalyticsLoading(false);
        setRefreshingStats(false);
      }
    }
  }, []);

  useEffect(() => {
    let left = false;

    // First visit from the dashboard: it already knows who I am
    if (!targetUserId && !cached.profile) {
      const known = getDashboardCache()?.profile;
      if (known) {
        setCurrentUser((now) => now || known);
        setProfile((now) => now || known);
      }
    }

    (async () => {
      const userId = await checkSignedIn(supabase.auth);
      if (left) return;
      if (!userId) {
        clearDashboardCache();
        router.push('/login');
        return;
      }

      const shown = cached.viewer || getDashboardCache()?.profile;
      if (shown && shown.id !== userId) {
        // Someone else signed in since: drop everything the last person saw
        clearDashboardCache();
        setCurrentUser(null);
        setProfile(null);
        setAnalytics(null);
      }

      const isOther = Boolean(targetUserId && targetUserId !== userId);
      const statsLoaded = fetchAnalytics(targetUserId || userId);

      // Other people's profiles come from the server, because the database only lets me read my own row
      const [{ data: me, error: meError }, other] = await Promise.all([
        supabase.from('users').select('*').eq('id', userId).single(),
        isOther
          ? fetch(`/api/users/profile?id=${encodeURIComponent(targetUserId!)}`, { cache: 'no-store' })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : null,
      ]);
      if (left) return;

      if (!me) {
        // Only a missing row means that the account is not set up yet
        if (meError?.code === 'PGRST116') router.push('/login');
        else setLoadFailed(true);
        return;
      }
      setCurrentUser(me);
      setPageCache(VIEWER_KEY, me, me.id);

      if (isOther && !other?.user) {
        toast.error('Profile Not Found', 'This profile could not be loaded, so you are seeing your own.');
        router.replace('/profile');
        return;
      }
      const shownNow: UserProfile = isOther ? other.user : me;
      setProfile((now) => mergeProfile(now, shownNow));
      await statsLoaded;
    })();

    return () => {
      left = true;
    };
  }, [supabase, router, targetUserId, cached, fetchAnalytics]);

  // Remember it for the next visit
  useEffect(() => {
    if (!profile || !currentUser || (targetUserId && profile.id !== targetUserId)) return;
    setPageCache<CachedProfile>(
      profileKey(profile.id),
      { profile, analytics: analytics?.targetUser.id === profile.id ? analytics : null },
      currentUser.id
    );
  }, [profile, analytics, currentUser, targetUserId]);

  const handleRefreshAnalytics = async () => {
    if (!profile || refreshingStats) return;
    setRefreshingStats(true);

    let ranked = true;
    if (canEdit) {
      ranked = await fetch('/api/leaderboard/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: profile.id }),
      }).then((res) => res.ok, () => false);
    }
    const outcome = await fetchAnalytics(profile.id, true);
    if (outcome === 'ok' && ranked) {
      toast.success('Stats Refreshed', 'Contest ratings, solved counts, and streak metrics are up to date.');
    } else if (outcome === 'ok') {
      toast.warning('Stats Refreshed', 'The numbers on this page are up to date, but the leaderboard could not be updated. Please try again later.');
    } else if (outcome === 'failed') {
      toast.error('Refresh Failed', 'Could not refresh live stats.');
    }
  };

  // ── Editing ──
  const fields: HandleFields = {
    lc: edits.lc ?? profile?.lc_handle ?? '',
    cf: edits.cf ?? profile?.cf_handle ?? '',
    at: edits.at ?? profile?.atcoder_handle ?? '',
    contact: edits.contact ?? profile?.contact_number ?? '',
  };

  const hasChanges = Boolean(
    profile &&
      canEdit &&
      (isHandleEdited(fields.lc, profile.lc_handle, cleanLeetCodeHandle) ||
        isHandleEdited(fields.cf, profile.cf_handle, cleanCodeforcesHandle) ||
        isHandleEdited(fields.at, profile.atcoder_handle, cleanAtCoderHandle) ||
        fields.contact.trim() !== (profile.contact_number || ''))
  );

  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(savedTimer.current), []);

  const handleSave = async () => {
    if (!profile || !canEdit || saving) return;
    clearTimeout(savedTimer.current);
    setSaving(true);
    setSaveSuccess(false);
    setSaveError(null);

    const saved = {
      lc_handle: cleanLeetCodeHandle(fields.lc) || null,
      cf_handle: cleanCodeforcesHandle(fields.cf) || null,
      // Only once the database has a place for it
      ...(hasAtCoderField(profile) ? { atcoder_handle: cleanAtCoderHandle(fields.at) || null } : {}),
      contact_number: fields.contact.trim() || null,
    };

    try {
      const res = await fetch('/api/users/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // What was typed goes as it is: the server refuses a link without a handle, which would only look empty here
        body: JSON.stringify({
          userId: profile.id,
          ...saved,
          ...(edits.lc !== undefined && { lc_handle: fields.lc.trim() }),
          ...(edits.cf !== undefined && { cf_handle: fields.cf.trim() }),
          ...(edits.at !== undefined && 'atcoder_handle' in saved && { atcoder_handle: fields.at.trim() }),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to save changes. Please try again.');

      setSaveSuccess(true);
      toast.success(
        'Profile Saved',
        isOwnProfile
          ? 'Your coding handles and profile details have been saved.'
          : `Successfully updated ${profile.full_name}'s profile handles.`
      );
      setProfile((now) => (now ? { ...now, ...saved } : now));
      setEdits((now) => editsAfterSave(now, fields));
      if (isOwnProfile) updateCachedProfile(saved);
      if ((await fetchAnalytics(profile.id, true)) === 'failed') {
        toast.warning('Stats Not Updated', 'Your changes are saved, but the new stats could not be loaded. Press Refresh to try again.');
      }
      savedTimer.current = setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      const message =
        err instanceof TypeError || !err?.message ? 'Could not reach the server. Please try again.' : err.message;
      setSaveError(message);
      toast.error('Save Failed', message);
    } finally {
      setSaving(false);
    }
  };

  const spotlight = useSpotlight<HTMLElement>();

  if (loading && loadFailed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card p-8 max-w-md text-center animate-scale-in">
          <h1 className="text-xl font-black text-surface-900 dark:text-surface-100">This profile didn&apos;t load</h1>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 mb-5">The server didn&apos;t answer. Nothing was lost.</p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary">
            <RefreshCw className="w-4 h-4" /> Try again
          </button>
        </div>
      </div>
    );
  }
  if (loading) {
    return (
      <div className={PAGE}>
        <Navbar key="nav" />
        <ProfileSkeleton />
      </div>
    );
  }

  const contestCount = (analytics?.codeforces.ratingHistory.length || 0) + (analytics?.leetcode.ratingHistory.length || 0);
  const tasks = analytics?.tasks;
  const { cfRating, lcRating } = getRatings(analytics);
  const tier = getLeaderboardTier('streak', { cf_rating: cfRating, lc_rating: lcRating });
  const accent = tier.platform === 'none' ? undefined : ({ '--accent': tierColor(tier) } as CSSProperties);
  const countsLoading = !analytics && analyticsLoading;
  const showsStats = activeTab !== 'personal' && activeTab !== 'preferences';

  return (
    <div className={PAGE} style={accent}>
      <Navbar key="nav" fullName={currentUser.full_name} role={currentUser.role} />

      <main key="page" ref={spotlight} className={`max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-4 ${entrance}`}>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push(isAdmin ? '/admin' : '/dashboard')}
            className="group inline-flex items-center gap-1.5 min-h-[32px] text-[13px] font-medium text-surface-500 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-300 transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <ArrowLeft className="w-4 h-4 transition-transform duration-300 ease-spring group-hover:-translate-x-1" />
            Back to {isAdmin ? 'Admin Panel' : 'Dashboard'}
          </button>
          {analytics?.syncedAt && (
            <span className="text-xs font-medium text-surface-500 dark:text-surface-400 tabular-nums">
              {analytics.fromCache ? 'Cached at ' : 'Synced at '}
              {new Date(analytics.syncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>

        <ProfileHero
          profile={profile}
          analytics={analytics}
          analyticsFailed={!analytics && !analyticsLoading}
          isOwnProfile={isOwnProfile}
          canEdit={canEdit}
          colorName={showRatingColors}
          showEdit={canEdit && activeTab !== 'personal'}
          refreshing={refreshingStats}
          refreshDisabled={refreshingStats || (analyticsLoading && !analytics)}
          onRefresh={handleRefreshAnalytics}
          onEdit={() => switchTab('personal')}
        />

        <ProfileTabs
          active={activeTab}
          onChange={switchTab}
          showPreferences={isOwnProfile}
          counts={{
            // undefined keeps their place while the stats load
            contests: countsLoading ? undefined : contestCount > 0 ? String(contestCount) : null,
            tasks: countsLoading ? undefined : tasks && tasks.totalAssigned > 0 ? `${tasks.completedCount}/${tasks.totalAssigned}` : null,
          }}
        />

        {analyticsError && showsStats && (
          <div role="alert" className="rise rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200">
            <span className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {analyticsError}
            </span>
            <button type="button" onClick={handleRefreshAnalytics} disabled={refreshingStats} className="font-bold underline underline-offset-2 hover:no-underline">
              Retry
            </button>
          </div>
        )}

        <div
          key={activeTab}
          role="tabpanel"
          aria-label={TAB_LABELS[activeTab]}
          className={`space-y-4 ${from === 'right' ? styles.fromRight : from === 'left' ? styles.fromLeft : ''}`}
        >
          {showsStats && !analytics && analyticsLoading && <PanelsSkeleton />}

          {activeTab === 'overview' && analytics && (
            <OverviewTab
              analytics={analytics}
              isOwnProfile={isOwnProfile}
              canEdit={canEdit}
              todayIST={todayIST}
              onOpenTasks={() => switchTab('tasks')}
              onOpenContests={() => switchTab('contests')}
              onOpenPersonal={() => switchTab('personal')}
            />
          )}

          {activeTab === 'contests' && analytics && (
            <ContestShowcase codeforces={analytics.codeforces} leetcode={analytics.leetcode} />
          )}

          {activeTab === 'tasks' && analytics && (
            <>
              <TasksAnalyticsCard
                tasks={analytics.tasks}
                recentTasks={analytics.recentTasks}
                canViewTaskDetails={analytics.viewerPermissions.canViewTaskDetails}
                isOwnProfile={isOwnProfile}
              />
              <ProblemSolvingBreakdown codeforces={analytics.codeforces} leetcode={analytics.leetcode} />
            </>
          )}

          {activeTab === 'personal' && (
            <PersonalTab
              profile={profile}
              analytics={analytics}
              analyticsFailed={!analytics && !analyticsLoading}
              isOwnProfile={isOwnProfile}
              viewerIsAdmin={isAdmin}
              canEdit={canEdit}
              fields={fields}
              onChange={(change) => {
                setSaveError(null);
                setEdits((now) => ({ ...now, ...change }));
              }}
              hasChanges={hasChanges}
              saving={saving}
              saveSuccess={saveSuccess}
              saveError={saveError}
              onSave={handleSave}
            />
          )}

          {activeTab === 'preferences' && isOwnProfile && (
            <PreferencesTab showRatingColors={showRatingColors} onRatingColorsChange={setShowRatingColors} />
          )}
        </div>
      </main>
    </div>
  );
}

function ProfileRoute() {
  const targetUserId = useSearchParams().get('id');
  // A separate page per person, so nothing of one profile can leak into the next
  return <ProfileContent key={targetUserId || 'me'} targetUserId={targetUserId} />;
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className={PAGE}>
          <Navbar />
          <ProfileSkeleton />
        </div>
      }
    >
      <ProfileRoute />
    </Suspense>
  );
}
