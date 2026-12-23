'use client';

import { Suspense, useEffect, useState, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import PlatformLogo from '@/components/PlatformLogo';
import RatingChart from '@/components/profile/RatingChart';
import StreakHeatmap from '@/components/profile/StreakHeatmap';
import TasksAnalyticsCard from '@/components/profile/TasksAnalyticsCard';
import ContestShowcase from '@/components/profile/ContestShowcase';
import ProblemSolvingBreakdown from '@/components/profile/ProblemSolvingBreakdown';
import { toast } from '@/components/Toast';
import type { UserProfile } from '@/lib/types';
import {
  cleanCodeforcesHandle,
  cleanLeetCodeHandle,
  getCodeforcesProfileUrl,
  getLeetCodeProfileUrl,
} from '@/lib/handles';
import {
  formatShortDateLabel,
  getProfileTodayIST,
  type ProfileAnalyticsPayload,
} from '@/lib/profileAnalytics';
import {
  getCFRatingTier,
  getLCRatingTier,
  getLeaderboardTier,
  RatingColoredName,
  useRatingColorPreference,
} from '@/lib/ratingColors';
import { updateCachedProfile } from '@/lib/dashboardCache';
import { useTheme, type Theme } from '@/components/ThemeProvider';
import {
  Loader2,
  Save,
  User,
  Mail,
  Phone,
  Hash,
  BookOpen,
  GitBranch,
  ExternalLink,
  CheckCircle,
  AlertCircle,
  ArrowLeft,
  Palette,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  RefreshCw,
  Flame,
  Trophy,
  CheckCircle2,
  Users,
  Calendar,
  LayoutGrid,
  ListChecks,
  ArrowRight,
  Pencil,
} from 'lucide-react';

type ProfileTab = 'overview' | 'contests' | 'tasks' | 'personal' | 'preferences';

const VALID_TABS = new Set<ProfileTab>(['overview', 'contests', 'tasks', 'personal', 'preferences']);

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card p-4 space-y-2.5">
            <div className="w-24 h-3 skeleton" />
            <div className="w-16 h-7 skeleton" />
            <div className="w-28 h-3 skeleton" />
          </div>
        ))}
      </div>
      <div className="card p-6 space-y-4">
        <div className="flex justify-between items-center">
          <div className="w-44 h-6 skeleton" />
          <div className="w-40 h-8 skeleton" />
        </div>
        <div className="h-56 skeleton" />
      </div>
      <div className="card p-6 space-y-4">
        <div className="w-48 h-6 skeleton" />
        <div className="h-36 skeleton" />
      </div>
    </div>
  );
}

function ProfileContent() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [analytics, setAnalytics] = useState<ProfileAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [refreshingStats, setRefreshingStats] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [showRatingColors, setShowRatingColors] = useRatingColorPreference();
  const { theme, setTheme } = useTheme();

  // Editable fields
  const [lcHandle, setLcHandle] = useState('');
  const [cfHandle, setCfHandle] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const router = useRouter();
  const searchParams = useSearchParams();
  const targetUserId = searchParams.get('id');
  const initialTabParam = searchParams.get('tab') as ProfileTab | null;

  const [activeTab, setActiveTab] = useState<ProfileTab>(() =>
    initialTabParam && VALID_TABS.has(initialTabParam) ? initialTabParam : 'overview'
  );

  const supabase = useMemo(() => createClient(), []);

  const isOwnProfile = profile && currentUser ? currentUser.id === profile.id : !targetUserId;
  const canEdit = isOwnProfile || currentUser?.role === 'admin';
  const todayIST = useMemo(() => getProfileTodayIST(), []);

  const switchTab = useCallback((tab: ProfileTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tab === 'overview') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', tab);
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  }, []);

  // Sync tab when navigating to a different user profile or explicit ?tab= param
  useEffect(() => {
    const tabParam = searchParams.get('tab') as ProfileTab | null;
    if (tabParam && VALID_TABS.has(tabParam)) {
      setActiveTab(tabParam);
    } else {
      setActiveTab('overview');
    }
  }, [targetUserId, searchParams]);

  // Ensure Preferences tab falls back cleanly when viewing someone else's profile
  useEffect(() => {
    if (!isOwnProfile && activeTab === 'preferences') {
      setActiveTab('overview');
    }
  }, [isOwnProfile, activeTab]);

  const fetchAnalytics = useCallback(async (profileId: string, forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshingStats(true);
    } else {
      setAnalyticsLoading(true);
    }
    setAnalyticsError(null);

    try {
      const res = await fetch(
        `/api/users/profile/analytics?userId=${encodeURIComponent(profileId)}${
          forceRefresh ? '&refresh=true' : ''
        }`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Could not load profile analytics.');
      }
      setAnalytics(data as ProfileAnalyticsPayload);
      if (data.targetUser) {
        setProfile(data.targetUser);
      }
    } catch (err: any) {
      setAnalyticsError(err?.message || 'Failed to load coding analytics.');
    } finally {
      setAnalyticsLoading(false);
      setRefreshingStats(false);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setAnalytics(null);
    setAnalyticsError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    const profileIdToFetch = targetUserId || user.id;

    // Other people's profiles come from the server, which leaves out contact details I may not see
    const [{ data: loggedInProfile }, target] = await Promise.all([
      supabase.from('users').select('*').eq('id', user.id).single(),
      targetUserId && targetUserId !== user.id
        ? fetch(`/api/users/profile?id=${encodeURIComponent(targetUserId)}`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : null,
    ]);

    if (!loggedInProfile) {
      router.push('/login');
      return;
    }
    setCurrentUser(loggedInProfile);

    if (targetUserId && targetUserId !== user.id && !target?.user) {
      toast.error('Profile Not Found', 'This profile could not be loaded, so you are seeing your own.');
      router.replace('/profile');
      return;
    }
    const activeProfile: UserProfile = target?.user || loggedInProfile;
    setProfile(activeProfile);
    setLcHandle(activeProfile.lc_handle || '');
    setCfHandle(activeProfile.cf_handle || '');
    setContactNumber(activeProfile.contact_number || '');
    setLoading(false);

    await fetchAnalytics(activeProfile.id, false);
  }, [supabase, router, targetUserId, fetchAnalytics]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleRefreshAnalytics = async () => {
    if (!profile || refreshingStats) return;
    setRefreshingStats(true);

    try {
      if (canEdit) {
        await fetch('/api/leaderboard/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: profile.id }),
        }).catch(() => null);
      }
      await fetchAnalytics(profile.id, true);
      toast.success('Stats Refreshed', 'Contest ratings, solved counts, and streak metrics are up to date.');
    } catch (err: any) {
      toast.error('Refresh Failed', err?.message || 'Could not refresh live stats.');
      setRefreshingStats(false);
    }
  };

  const handleSave = async () => {
    if (!profile || !canEdit) return;
    setSaving(true);
    setSaveSuccess(false);
    setSaveError(null);

    const cleanedLc = cleanLeetCodeHandle(lcHandle) || null;
    const cleanedCf = cleanCodeforcesHandle(cfHandle) || null;
    const cleanedContact = contactNumber.trim() || null;

    try {
      const res = await fetch('/api/users/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          lc_handle: cleanedLc,
          cf_handle: cleanedCf,
          contact_number: cleanedContact,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        const errorMsg = data?.error || 'Failed to save changes. Please try again.';
        setSaveError(errorMsg);
        toast.error('Save Failed', errorMsg);
      } else {
        setSaveSuccess(true);
        toast.success(
          'Profile Saved',
          isOwnProfile
            ? 'Your coding handles and profile details have been saved.'
            : `Successfully updated ${profile.full_name}'s profile handles.`
        );
        setLcHandle(cleanedLc || '');
        setCfHandle(cleanedCf || '');
        setContactNumber(cleanedContact || '');
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                lc_handle: cleanedLc,
                cf_handle: cleanedCf,
                contact_number: cleanedContact,
              }
            : null
        );
        if (isOwnProfile) {
          updateCachedProfile({
            lc_handle: cleanedLc,
            cf_handle: cleanedCf,
            contact_number: cleanedContact,
          });
        }
        await fetchAnalytics(profile.id, true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch (err: any) {
      const errorMsg = err?.message || 'Failed to save changes. Please try again.';
      setSaveError(errorMsg);
      toast.error('Save Failed', errorMsg);
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = Boolean(
    profile &&
      canEdit &&
      ((cleanLeetCodeHandle(lcHandle) || '') !== (cleanLeetCodeHandle(profile.lc_handle) || '') ||
        (cleanCodeforcesHandle(cfHandle) || '') !== (cleanCodeforcesHandle(profile.cf_handle) || '') ||
        (contactNumber.trim() || '') !== (profile.contact_number || ''))
  );

  // Derived hero & KPI helpers
  const cfRating = analytics?.codeforces.rating ?? analytics?.statsSnapshot?.cf_rating ?? null;
  const lcRating =
    analytics?.leetcode.contestRating ??
    (analytics?.statsSnapshot?.lc_rating ? Math.round(analytics.statsSnapshot.lc_rating) : null);
  const cfTier = getCFRatingTier(cfRating);
  const lcTier = getLCRatingTier(lcRating);
  const heroTier = getLeaderboardTier('streak', {
    cf_rating: cfRating,
    lc_rating: lcRating,
  });

  const cleanLC = cleanLeetCodeHandle(profile?.lc_handle);
  const cleanCF = cleanCodeforcesHandle(profile?.cf_handle);
  const lcUrl = getLeetCodeProfileUrl(profile?.lc_handle);
  const cfUrl = getCodeforcesProfileUrl(profile?.cf_handle);

  const totalContestsCount =
    (analytics?.codeforces.ratingHistory.length || 0) +
    (analytics?.leetcode.ratingHistory.length || 0);

  const tabs = useMemo(() => {
    const items: Array<{
      key: ProfileTab;
      label: string;
      icon: typeof LayoutGrid;
      badge?: string | null;
    }> = [
      { key: 'overview', label: 'Overview', icon: LayoutGrid },
      {
        key: 'contests',
        label: 'Contests',
        icon: Trophy,
        badge: totalContestsCount > 0 ? String(totalContestsCount) : null,
      },
      {
        key: 'tasks',
        label: 'Tasks & Skills',
        icon: ListChecks,
        badge:
          analytics && analytics.tasks.totalAssigned > 0
            ? `${analytics.tasks.completedCount}/${analytics.tasks.totalAssigned}`
            : null,
      },
      { key: 'personal', label: 'Personal Info', icon: User },
    ];
    if (isOwnProfile) {
      items.push({ key: 'preferences', label: 'Preferences', icon: Palette });
    }
    return items;
  }, [isOwnProfile, totalContestsCount, analytics]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
        <div className="h-16 border-b border-surface-200/70 dark:border-surface-800/80 glass-card" />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="w-36 h-5 skeleton" />
          <div className="card p-6 flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl skeleton shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="w-48 h-6 skeleton" />
              <div className="w-64 h-4 skeleton" />
            </div>
          </div>
          <div className="w-96 h-10 skeleton" />
          <AnalyticsSkeleton />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pb-16 transition-colors duration-150">
      <Navbar
        fullName={currentUser?.full_name || profile?.full_name || ''}
        role={(currentUser?.role || profile?.role) as any}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-5">
        {/* Back Breadcrumb */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => router.push(currentUser?.role === 'admin' ? '/admin' : '/dashboard')}
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-surface-500 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors group cursor-pointer font-medium"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            Back to {currentUser?.role === 'admin' ? 'Admin Panel' : 'Dashboard'}
          </button>

          {analytics?.syncedAt && (
            <span className="text-[11px] font-medium text-surface-400 dark:text-surface-500 tabular-nums">
              {analytics.fromCache ? 'Cached · ' : 'Synced '}
              {new Date(analytics.syncedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>

        {/* ─── SLEEK EDITORIAL PROFILE HEADER CARD ─────────────────────────── */}
        <section className="card relative overflow-hidden p-5 sm:p-6 animate-fade-in">
          {/* Whisper-subtle top-right radial highlight */}
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-brand-500/[0.06] dark:bg-brand-400/[0.07] blur-2xl"
            aria-hidden="true"
          />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            {/* Left: Clean Avatar + Identity */}
            <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0">
              <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white font-black text-2xl sm:text-3xl shadow-md shadow-brand-500/20 ring-1 ring-black/5 dark:ring-white/10 shrink-0">
                {profile?.full_name?.charAt(0)?.toUpperCase() || '?'}
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-surface-900 dark:text-surface-100 truncate">
                    <RatingColoredName
                      name={profile?.full_name || ''}
                      tier={heroTier}
                      enabled={showRatingColors && heroTier.platform !== 'none'}
                    />
                  </h1>

                  {isOwnProfile && (
                    <span className="text-[10px] font-bold bg-brand-50 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-800/70 px-2 py-0.5 rounded-full">
                      YOU
                    </span>
                  )}

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                      profile?.role === 'admin'
                        ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80'
                        : profile?.role === 'common_mentor'
                          ? 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/80'
                          : 'bg-surface-100 text-surface-700 border-surface-200 dark:bg-surface-850 dark:text-surface-300 dark:border-surface-700'
                    }`}
                  >
                    {profile?.role === 'common_mentor'
                      ? 'Common Mentor'
                      : profile?.role === 'user'
                        ? 'Member'
                        : profile?.role}
                  </span>

                  {profile?.approval_status && profile.approval_status !== 'approved' && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                        profile.approval_status === 'pending'
                          ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80'
                          : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/80'
                      }`}
                    >
                      {profile.approval_status}
                    </span>
                  )}
                </div>

                {/* Single Clean Metadata Line */}
                <p className="text-xs text-surface-500 dark:text-surface-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {profile?.email && <span className="truncate">{profile.email}</span>}
                  {profile?.year && (
                    <>
                      {profile.email && <span className="text-surface-300 dark:text-surface-700">·</span>}
                      <span className="font-medium text-surface-700 dark:text-surface-300">
                        {profile.year === 'Alumni' ? 'Alumni' : `Year ${profile.year}`}
                      </span>
                    </>
                  )}
                  {profile?.branch && (
                    <>
                      <span className="text-surface-300 dark:text-surface-700">·</span>
                      <span>{profile.branch}</span>
                    </>
                  )}
                  {profile?.roll_number && (
                    <>
                      <span className="text-surface-300 dark:text-surface-700">·</span>
                      <span className="font-mono">{profile.roll_number}</span>
                    </>
                  )}
                </p>

                {/* Compact Platform Handle Links */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {lcUrl && cleanLC ? (
                    <a
                      href={lcUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-50 dark:bg-surface-850 text-surface-700 dark:text-surface-200 border border-surface-200/90 dark:border-surface-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors"
                    >
                      <PlatformLogo platform="LeetCode" className="w-3.5 h-3.5" />
                      <span>{cleanLC}</span>
                      {analytics && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            analytics.leetcode.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          title={
                            analytics.leetcode.status === 'ok'
                              ? 'LeetCode synced'
                              : analytics.leetcode.errorMsg || 'Sync warning'
                          }
                        />
                      )}
                      <ExternalLink className="w-3 h-3 text-surface-400" />
                    </a>
                  ) : (
                    canEdit && (
                      <button
                        type="button"
                        onClick={() => switchTab('personal')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-50 dark:bg-surface-850 text-surface-400 border border-dashed border-surface-300 dark:border-surface-700 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                      >
                        <PlatformLogo platform="LeetCode" className="w-3.5 h-3.5 opacity-60" />
                        <span>Link LeetCode</span>
                      </button>
                    )
                  )}

                  {cfUrl && cleanCF ? (
                    <a
                      href={cfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-50 dark:bg-surface-850 text-surface-700 dark:text-surface-200 border border-surface-200/90 dark:border-surface-800 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                    >
                      <PlatformLogo platform="Codeforces" className="w-3.5 h-3.5" />
                      <span>{cleanCF}</span>
                      {analytics && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            analytics.codeforces.status === 'ok' ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                          title={
                            analytics.codeforces.status === 'ok'
                              ? 'Codeforces synced'
                              : analytics.codeforces.errorMsg || 'Sync warning'
                          }
                        />
                      )}
                      <ExternalLink className="w-3 h-3 text-surface-400" />
                    </a>
                  ) : (
                    canEdit && (
                      <button
                        type="button"
                        onClick={() => switchTab('personal')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-50 dark:bg-surface-850 text-surface-400 border border-dashed border-surface-300 dark:border-surface-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                      >
                        <PlatformLogo platform="Codeforces" className="w-3.5 h-3.5 opacity-60" />
                        <span>Link Codeforces</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Right: Compact Standings + Actions */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
              {analytics?.ranks &&
                (analytics.ranks.streakRank ||
                  analytics.ranks.totalSolvedRank ||
                  analytics.ranks.cfRatingRank ||
                  analytics.ranks.lcRatingRank) && (
                  <div className="inline-flex flex-wrap items-center divide-x divide-surface-200 dark:divide-surface-800 rounded-xl border border-surface-200/90 dark:border-surface-800 bg-surface-50/70 dark:bg-surface-850/70 text-xs">
                    {[
                      {
                        label: 'Streak',
                        rank: analytics.ranks.streakRank,
                        tone: 'text-orange-600 dark:text-orange-400',
                      },
                      {
                        label: 'Solved',
                        rank: analytics.ranks.totalSolvedRank,
                        tone: 'text-emerald-600 dark:text-emerald-400',
                      },
                      {
                        label: 'CF',
                        rank: analytics.ranks.cfRatingRank,
                        tone: 'text-blue-600 dark:text-blue-400',
                      },
                      {
                        label: 'LC',
                        rank: analytics.ranks.lcRatingRank,
                        tone: 'text-amber-600 dark:text-amber-400',
                      },
                    ]
                      .filter((r) => r.rank !== null)
                      .map((r) => (
                        <div key={r.label} className="px-2.5 py-1.5 flex items-baseline gap-1 tabular-nums">
                          <span className="text-[10px] font-semibold uppercase text-surface-400">
                            {r.label}
                          </span>
                          <span className={`font-extrabold ${r.tone}`}>#{r.rank}</span>
                        </div>
                      ))}
                  </div>
                )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRefreshAnalytics}
                  disabled={refreshingStats || analyticsLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-surface-850 border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshingStats ? 'animate-spin text-brand-500' : ''}`}
                  />
                  {refreshingStats ? 'Refreshing…' : 'Refresh'}
                </button>

                {canEdit && activeTab !== 'personal' && (
                  <button
                    type="button"
                    onClick={() => switchTab('personal')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-900 hover:bg-brand-600 text-white dark:bg-brand-600 dark:hover:bg-brand-500 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {isOwnProfile ? 'Edit Info' : 'Edit Handles'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ─── SUBSECTION TABS BAR ─────────────────────────────────────────── */}
        <nav
          aria-label="Profile sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
        >
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-surface-900 border border-surface-200/90 dark:border-surface-800 shadow-2xs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => switchTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-500/20'
                      : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100/80 dark:hover:bg-surface-850'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Non-fatal Analytics Warning */}
        {analyticsError && activeTab !== 'personal' && activeTab !== 'preferences' && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{analyticsError}</span>
            </div>
            <button
              type="button"
              onClick={handleRefreshAnalytics}
              className="font-bold underline hover:no-underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: OVERVIEW                                                   */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {analyticsLoading && !analytics ? (
              <AnalyticsSkeleton />
            ) : analytics ? (
              <>
                {/* 4-Card KPI Summary Strip */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 animate-fade-in">
                  <div className="card p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                        Coding Streak
                      </p>
                      <p className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-0.5 tabular-nums flex items-center gap-1">
                        <span>{analytics.tasks.currentStreak}</span>
                        <span className="text-base">
                          {analytics.tasks.currentStreak > 0 ? '🔥' : ''}
                        </span>
                      </p>
                      <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 tabular-nums">
                        Best: {analytics.tasks.maxStreak}d · {analytics.tasks.activeTaskDays} active
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 shrink-0">
                      <Flame className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                          Tasks Completed
                        </p>
                        <p className="text-2xl font-black text-surface-900 dark:text-surface-100 mt-0.5 tabular-nums">
                          {analytics.tasks.completedCount}
                          <span className="text-sm font-semibold text-surface-400 ml-1">
                            / {analytics.tasks.totalAssigned}
                          </span>
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden mt-2.5">
                      <div
                        className="h-full bg-gradient-to-r from-brand-500 to-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${analytics.tasks.completionRate}%` }}
                      />
                    </div>
                  </div>

                  <div className="card p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                        Codeforces
                      </p>
                      <p className={`text-2xl font-black mt-0.5 tabular-nums ${cfTier.colorClass}`}>
                        {cfRating || 'Unrated'}
                      </p>
                      <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 truncate tabular-nums">
                        {analytics.codeforces.maxRating
                          ? `Peak ${analytics.codeforces.maxRating}`
                          : cfTier.label}{' '}
                        · {analytics.codeforces.totalSolved} solved
                      </p>
                    </div>
                    <PlatformLogo platform="Codeforces" framed className="w-9 h-9 shrink-0" />
                  </div>

                  <div className="card p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                        LeetCode
                      </p>
                      <p className={`text-2xl font-black mt-0.5 tabular-nums ${lcTier.colorClass}`}>
                        {lcRating || 'Unrated'}
                      </p>
                      <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5 truncate tabular-nums">
                        {analytics.leetcode.attendedContestsCount > 0
                          ? `${analytics.leetcode.attendedContestsCount} contests`
                          : lcTier.label}{' '}
                        · {analytics.leetcode.totalSolved} solved
                      </p>
                    </div>
                    <PlatformLogo platform="LeetCode" framed className="w-9 h-9 shrink-0" />
                  </div>
                </section>

                {/* Rating Progression Chart */}
                <RatingChart
                  key={`rating-overview-${analytics.targetUser.id}`}
                  codeforces={analytics.codeforces}
                  leetcode={analytics.leetcode}
                  canEdit={canEdit}
                  onJumpToSettings={() => switchTab('personal')}
                />

                {/* Streaks & Consistency Heatmap */}
                <StreakHeatmap
                  key={`streak-overview-${analytics.targetUser.id}`}
                  tasks={analytics.tasks}
                  codeforces={analytics.codeforces}
                  leetcode={analytics.leetcode}
                  isOwnProfile={isOwnProfile}
                  todayIST={todayIST}
                />

                {/* Quick Subsection Bridges (Tasks Snapshot + Contests Snapshot) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
                  {/* Tasks Snapshot */}
                  <div className="card p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400">
                            <ListChecks className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">
                              Task Completion Breakdown
                            </h3>
                            <p className="text-[11px] text-surface-500 dark:text-surface-400">
                              +{analytics.tasks.completedLast7Days} solved in last 7 days
                            </p>
                          </div>
                        </div>
                        <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {analytics.tasks.totalAssigned > 0
                            ? `${analytics.tasks.completionRate}%`
                            : '—'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                        {analytics.tasks.byPlatform.map((p) => (
                          <div
                            key={p.platform}
                            className="rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 p-2.5"
                          >
                            <div className="flex items-center gap-1.5 mb-1">
                              <PlatformLogo platform={p.platform} framed className="w-4 h-4" />
                              <span className="text-[11px] font-semibold text-surface-700 dark:text-surface-300 truncate">
                                {p.platform}
                              </span>
                            </div>
                            <div className="text-sm font-black text-surface-900 dark:text-surface-100 tabular-nums">
                              {p.completed}
                              <span className="text-[11px] font-medium text-surface-400">
                                /{p.total}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => switchTab('tasks')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 self-start cursor-pointer"
                    >
                      Open Tasks &amp; Problem Solving Details <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Latest Contests Snapshot */}
                  <div className="card p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400">
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">
                              Recent Contests
                            </h3>
                            <p className="text-[11px] text-surface-500 dark:text-surface-400">
                              {totalContestsCount} rated rounds recorded
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5 mb-4">
                        {[analytics.codeforces.latestContest, analytics.leetcode.latestContest]
                          .filter(Boolean)
                          .map((c) => (
                            <div
                              key={c!.id}
                              className="flex items-center justify-between gap-3 rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200/80 dark:border-surface-800 px-3 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <PlatformLogo platform={c!.platform} framed className="w-5 h-5" />
                                <div className="min-w-0">
                                  <p className="font-semibold text-surface-900 dark:text-surface-100 truncate">
                                    {c!.contestName}
                                  </p>
                                  <p className="text-[11px] text-surface-400">
                                    {formatShortDateLabel(c!.dateISO)}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right shrink-0 tabular-nums">
                                <div className="font-bold text-surface-900 dark:text-surface-100">
                                  {c!.rank ? `#${c!.rank.toLocaleString()}` : '—'}
                                </div>
                                <div className="text-[11px] text-surface-500 dark:text-surface-400">
                                  {c!.newRating}
                                  {c!.delta !== null && (
                                    <span
                                      className={`ml-1 font-bold ${
                                        c!.delta >= 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-rose-600 dark:text-rose-400'
                                      }`}
                                    >
                                      ({c!.delta >= 0 ? `+${c!.delta}` : c!.delta})
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        {!analytics.codeforces.latestContest && !analytics.leetcode.latestContest && (
                          <p className="text-xs text-surface-500 dark:text-surface-400 py-4 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl">
                            No recent contests synced yet.
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => switchTab('contests')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 self-start cursor-pointer"
                    >
                      Open Full Contest History <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: CONTESTS                                                   */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'contests' && (
          <div className="space-y-6">
            {analyticsLoading && !analytics ? (
              <AnalyticsSkeleton />
            ) : analytics ? (
              <ContestShowcase
                key={`contests-${analytics.targetUser.id}`}
                codeforces={analytics.codeforces}
                leetcode={analytics.leetcode}
              />
            ) : null}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: TASKS & SKILLS                                             */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'tasks' && (
          <div className="space-y-6">
            {analyticsLoading && !analytics ? (
              <AnalyticsSkeleton />
            ) : analytics ? (
              <>
                <TasksAnalyticsCard
                  key={`tasks-${analytics.targetUser.id}`}
                  tasks={analytics.tasks}
                  recentTasks={analytics.recentTasks}
                  canViewTaskDetails={analytics.viewerPermissions.canViewTaskDetails}
                  isOwnProfile={isOwnProfile}
                />
                <ProblemSolvingBreakdown
                  key={`breakdown-${analytics.targetUser.id}`}
                  codeforces={analytics.codeforces}
                  leetcode={analytics.leetcode}
                />
              </>
            ) : null}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 4: PERSONAL INFO & HANDLES                                    */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'personal' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
            {/* Left Column: Personal Info & Mentorship */}
            <div className="lg:col-span-5 space-y-6">
              <div className="card p-6">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-4 flex items-center gap-2">
                  <User className="w-5 h-5 text-brand-500" />
                  Personal Information
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                  <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3.5 border border-surface-100 dark:border-surface-800 sm:col-span-2 lg:col-span-1 xl:col-span-2">
                    <div className="flex items-center gap-2 mb-1">
                      <Mail className="w-3.5 h-3.5 text-surface-400" />
                      <label className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                        Email
                      </label>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-surface-800 dark:text-surface-200 break-all">
                      {profile?.email || 'Private'}
                    </p>
                  </div>

                  <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3.5 border border-surface-100 dark:border-surface-800">
                    <div className="flex items-center gap-2 mb-1">
                      <Hash className="w-3.5 h-3.5 text-surface-400" />
                      <label className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                        Roll Number
                      </label>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-surface-800 dark:text-surface-200 font-mono">
                      {profile?.roll_number || (profile?.email ? '—' : 'Private')}
                    </p>
                  </div>

                  <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3.5 border border-surface-100 dark:border-surface-800">
                    <div className="flex items-center gap-2 mb-1">
                      <BookOpen className="w-3.5 h-3.5 text-surface-400" />
                      <label className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                        Year
                      </label>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-surface-800 dark:text-surface-200">
                      {profile?.year === 'Alumni'
                        ? '🎓 Alumni'
                        : profile?.year
                          ? `Year ${profile.year}`
                          : '—'}
                    </p>
                  </div>

                  <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3.5 border border-surface-100 dark:border-surface-800">
                    <div className="flex items-center gap-2 mb-1">
                      <GitBranch className="w-3.5 h-3.5 text-surface-400" />
                      <label className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                        Branch
                      </label>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-surface-800 dark:text-surface-200">
                      {profile?.branch || '—'}
                    </p>
                  </div>

                  {profile?.created_at && (
                    <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3.5 border border-surface-100 dark:border-surface-800">
                      <div className="flex items-center gap-2 mb-1">
                        <Calendar className="w-3.5 h-3.5 text-surface-400" />
                        <label className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                          Joined
                        </label>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-surface-800 dark:text-surface-200">
                        {formatShortDateLabel(profile.created_at)}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {analytics && (
                <div className="card p-6">
                  <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-4 flex items-center gap-2">
                    <Users className="w-5 h-5 text-purple-500" />
                    Mentorship &amp; Cohort
                  </h2>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-800/60">
                      <div>
                        <p className="text-xs font-bold text-purple-900 dark:text-purple-200">
                          Cohort Size
                        </p>
                        <p className="text-[11px] text-purple-700 dark:text-purple-300">
                          Active mentees mentored by{' '}
                          {isOwnProfile ? 'you' : profile?.full_name?.split(' ')[0]}
                        </p>
                      </div>
                      <span className="text-2xl font-black text-purple-600 dark:text-purple-400 tabular-nums">
                        {analytics.mentorship.menteesCount}
                      </span>
                    </div>

                    {analytics.viewerPermissions.canViewMentorshipDetails && (
                      <>
                        {analytics.mentorship.mentors.length > 0 && (
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-surface-400 mb-2">
                              Mentors ({analytics.mentorship.mentors.length})
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {analytics.mentorship.mentors.map((m) => (
                                <Link
                                  key={m.id}
                                  href={`/profile?id=${m.id}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 hover:border-brand-300 dark:hover:border-brand-700 text-surface-800 dark:text-surface-200 transition-colors"
                                >
                                  <span>{m.full_name}</span>
                                  {m.year && (
                                    <span className="text-[10px] text-surface-400">
                                      · Y{m.year === 'Alumni' ? '🎓' : m.year}
                                    </span>
                                  )}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}

                        {analytics.mentorship.mentees.length > 0 && (
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-surface-400 mb-2">
                              Mentees ({analytics.mentorship.mentees.length})
                            </p>
                            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                              {analytics.mentorship.mentees.map((m) => (
                                <Link
                                  key={m.id}
                                  href={`/profile?id=${m.id}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-800 hover:border-brand-300 dark:hover:border-brand-700 text-surface-800 dark:text-surface-200 transition-colors"
                                >
                                  <span>{m.full_name}</span>
                                  {m.year && (
                                    <span className="text-[10px] text-surface-400">
                                      · Y{m.year === 'Alumni' ? '🎓' : m.year}
                                    </span>
                                  )}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Editable Platform Handles & Contact */}
            <div className="lg:col-span-7 card p-6 h-fit">
              <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-1 flex items-center gap-2">
                <ExternalLink className="w-5 h-5 text-brand-500" />
                Platform Profiles &amp; Contact
              </h2>
              <p className="text-xs text-surface-500 dark:text-surface-400 mb-5">
                {isOwnProfile
                  ? 'Update your coding handles or mobile number anytime. Saving automatically re-syncs your stats.'
                  : currentUser?.role === 'admin'
                    ? 'You are viewing this member as an Admin. You can correct their handles or contact details if needed.'
                    : 'Platform handles and contact details for this member.'}
              </p>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                      LeetCode Username
                    </label>
                    {analytics?.leetcode.connected && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          analytics.leetcode.status === 'ok'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {analytics.leetcode.status === 'ok' ? 'Verified' : 'Needs Attention'}
                      </span>
                    )}
                  </div>
                  {canEdit ? (
                    <div className="relative">
                      <input
                        type="text"
                        value={lcHandle}
                        onChange={(e) => setLcHandle(e.target.value)}
                        placeholder="e.g. johndoe"
                        className="input-field pl-10"
                      />
                      <div className="absolute left-3 top-1/2 -translate-y-1/2">
                        <div className="w-5 h-5 rounded platform-lc flex items-center justify-center">
                          <span className="text-[10px] font-black text-white">LC</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3 border border-surface-100 dark:border-surface-800 flex items-center gap-3">
                      <div className="w-5 h-5 rounded platform-lc flex items-center justify-center shrink-0">
                        <span className="text-[10px] font-black text-white">LC</span>
                      </div>
                      <span className="text-sm font-semibold text-surface-800 dark:text-surface-200">
                        {cleanLeetCodeHandle(profile?.lc_handle) || 'Not set'}
                      </span>
                    </div>
                  )}

                  {getLeetCodeProfileUrl(lcHandle || profile?.lc_handle) && (
                    <a
                      href={getLeetCodeProfileUrl(lcHandle || profile?.lc_handle)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 mt-1.5 transition-colors font-medium"
                    >
                      <ExternalLink className="w-3 h-3" /> View on LeetCode (
                      {cleanLeetCodeHandle(lcHandle || profile?.lc_handle)})
                    </a>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                      Codeforces Handle
                    </label>
                    {analytics?.codeforces.connected && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          analytics.codeforces.status === 'ok'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {analytics.codeforces.status === 'ok' ? 'Verified' : 'Needs Attention'}
                      </span>
                    )}
                  </div>
                  {canEdit ? (
                    <div className="relative">
                      <input
                        type="text"
                        value={cfHandle}
                        onChange={(e) => setCfHandle(e.target.value)}
                        placeholder="e.g. tourist"
                        className="input-field pl-10"
                      />
                      <div className="absolute left-3 top-1/2 -translate-y-1/2">
                        <div className="w-5 h-5 rounded platform-cf flex items-center justify-center">
                          <span className="text-[10px] font-black text-white">CF</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3 border border-surface-100 dark:border-surface-800 flex items-center gap-3">
                      <div className="w-5 h-5 rounded platform-cf flex items-center justify-center shrink-0">
                        <span className="text-[10px] font-black text-white">CF</span>
                      </div>
                      <span className="text-sm font-semibold text-surface-800 dark:text-surface-200">
                        {cleanCodeforcesHandle(profile?.cf_handle) || 'Not set'}
                      </span>
                    </div>
                  )}

                  {getCodeforcesProfileUrl(cfHandle || profile?.cf_handle) && (
                    <a
                      href={getCodeforcesProfileUrl(cfHandle || profile?.cf_handle)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 mt-1.5 transition-colors font-medium"
                    >
                      <ExternalLink className="w-3 h-3" /> View on Codeforces (
                      {cleanCodeforcesHandle(cfHandle || profile?.cf_handle)})
                    </a>
                  )}
                </div>

                {/* Privacy Requirement Advisory */}
                <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/60 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 mt-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-amber-950 dark:text-amber-100">
                      Important Privacy Requirement for Rankings &amp; Task Sync:
                    </p>
                    <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                      Make sure your <strong>LeetCode profile and submission history</strong> are
                      set to <strong>Public</strong> in your LeetCode Account Privacy settings. If
                      set to Private, our system cannot pull contest ratings, questions solved, or
                      verify assigned tasks.
                    </p>
                  </div>
                </div>

                {/* Mobile Number */}
                <div className="pt-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-1.5">
                    Mobile Number
                  </label>
                  {canEdit ? (
                    <div className="relative">
                      <input
                        type="tel"
                        value={contactNumber}
                        onChange={(e) => setContactNumber(e.target.value)}
                        placeholder="e.g. +91 9876543210"
                        className="input-field pl-10"
                      />
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                    </div>
                  ) : (
                    <div className="bg-surface-50 dark:bg-surface-850 rounded-xl p-3 border border-surface-100 dark:border-surface-800 flex items-center gap-3">
                      <Phone className="w-4 h-4 text-surface-400 shrink-0" />
                      <span className="text-sm font-semibold text-surface-800 dark:text-surface-200">
                        {profile?.contact_number || (profile?.email ? 'Not provided' : 'Private')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {canEdit && (
                <div className="mt-6 flex items-center gap-3 flex-wrap">
                  <button
                    onClick={handleSave}
                    disabled={saving || !hasChanges}
                    className="btn-primary"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Saving…
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />{' '}
                        {isOwnProfile
                          ? 'Save Changes'
                          : `Save ${profile?.full_name?.split(' ')[0] || "User"}'s Handles`}
                      </>
                    )}
                  </button>

                  {saveSuccess && (
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-sm font-semibold animate-fade-in">
                      <CheckCircle className="w-4 h-4" /> Saved successfully!
                    </div>
                  )}
                  {saveError && (
                    <div className="flex items-center gap-1.5 text-red-600 dark:text-red-400 text-sm font-semibold animate-fade-in">
                      <AlertCircle className="w-4 h-4" /> {saveError}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 5: DISPLAY PREFERENCES (OWN PROFILE ONLY)                     */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'preferences' && isOwnProfile && (
          <section className="card p-6 animate-fade-in max-w-4xl">
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-1 flex items-center gap-2">
              <Palette className="w-5 h-5 text-brand-500" />
              Display Preferences
            </h2>
            <p className="text-xs text-surface-500 dark:text-surface-400 mb-5">
              Customize your personal appearance and leaderboard viewing preferences.
            </p>

            <div className="space-y-4">
              {/* Theme Mode Switcher */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-800">
                <div className="space-y-1">
                  <span className="text-sm font-bold text-surface-900 dark:text-surface-100 flex items-center gap-1.5">
                    <Sun className="w-4 h-4 text-amber-500 dark:hidden" />
                    <Moon className="w-4 h-4 text-brand-400 hidden dark:inline" />
                    Color Theme
                  </span>
                  <p className="text-xs text-surface-500 dark:text-surface-400 leading-relaxed max-w-lg">
                    Choose between Light, Dark, or match your device&apos;s System appearance automatically.
                  </p>
                </div>

                <div className="inline-flex items-center p-1 rounded-xl bg-surface-200/70 dark:bg-surface-900 border border-surface-200 dark:border-surface-700 shrink-0 self-end sm:self-center">
                  {([
                    { key: 'light', label: 'Light', icon: Sun },
                    { key: 'dark', label: 'Dark', icon: Moon },
                    { key: 'system', label: 'System', icon: Monitor },
                  ] as const).map((option) => {
                    const Icon = option.icon;
                    const active = theme === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2;
                          const y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2;
                          setTheme(option.key as Theme, { x, y });
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-surface-800 text-brand-600 dark:text-brand-300 shadow-sm border border-surface-200/80 dark:border-surface-700'
                            : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Leaderboard Rating Colors Switch */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-surface-900 dark:text-surface-100 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Codeforces Rating Colors in Leaderboard
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        showRatingColors
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-surface-200 text-surface-600 dark:bg-surface-800 dark:text-surface-400'
                      }`}
                    >
                      {showRatingColors ? 'Enabled' : 'Off (Default)'}
                    </span>
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 leading-relaxed max-w-lg">
                    Color participant handles and personal ranking banners according to Codeforces contest rating tiers (Newbie, Pupil, Specialist, Expert, Master, Grandmaster). Off by default.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showRatingColors;
                      setShowRatingColors(next);
                      toast.info(
                        'Preference Updated',
                        next
                          ? 'Rating colors enabled for leaderboard handles and banners.'
                          : 'Rating colors disabled (clean monochrome default restored).'
                      );
                    }}
                    role="switch"
                    aria-checked={showRatingColors}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 dark:focus:ring-offset-surface-900 ${
                      showRatingColors ? 'bg-brand-600' : 'bg-surface-300 dark:bg-surface-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        showRatingColors ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Visual Preview */}
              <div className="p-3.5 rounded-xl border border-dashed border-surface-200 dark:border-surface-800 bg-white/50 dark:bg-surface-900/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs">
                <span className="font-semibold text-surface-500 dark:text-surface-400 shrink-0">
                  Preview in Leaderboard:
                </span>
                <div className="flex items-center gap-3 flex-wrap">
                  {showRatingColors ? (
                    <>
                      <span className="font-semibold text-gray-500 dark:text-gray-400">
                        newbie_coder
                      </span>
                      <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                        specialist
                      </span>
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        expert_dev
                      </span>
                      <span className="font-semibold text-purple-600 dark:text-purple-400">
                        candidate_master
                      </span>
                      <span className="inline-flex items-baseline font-semibold">
                        <span className="text-surface-900 dark:text-surface-100 font-extrabold">
                          t
                        </span>
                        <span className="text-red-600 dark:text-red-500 font-bold">ourist</span>
                      </span>
                    </>
                  ) : (
                    <span className="text-surface-900 dark:text-surface-100 font-semibold">
                      Standard text color (Default: clean monochrome names)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
          <div className="flex items-center gap-3 text-surface-500 dark:text-surface-400">
            <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
            <span className="text-sm font-medium">Loading Profile…</span>
          </div>
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
