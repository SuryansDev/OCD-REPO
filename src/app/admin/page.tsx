'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import SegmentedControl from '@/components/motion/SegmentedControl';
import { useEntrance } from '@/components/motion/useEntrance';
import { getPageCache, setPageCache } from '@/lib/pageCache';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { countMoves } from '@/lib/yearProgress';
import EmailReminders from '@/components/admin/EmailReminders';
import { toast } from '@/components/Toast';
import type { UserProfile, ApprovalStatus, UserStats } from '@/lib/types';
import { 
  cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, 
  getAtCoderProfileUrl, getCodeforcesProfileUrl, getLeetCodeProfileUrl 
} from '@/lib/handles';
import { 
  Loader2, CheckCircle, XCircle, Shield, ShieldAlert, Link as LinkIcon,
  ExternalLink, AlertTriangle, Copy, Check, Search, Filter, Edit2, 
  CheckCircle2, RefreshCw, HelpCircle
} from 'lucide-react';

const FILTER_PILLS = {
  all: 'bg-brand-600',
  issues: 'bg-amber-500',
  active: 'bg-emerald-600',
  deactivated: 'bg-red-600',
};

/** 'unknown': not checked yet, which is nobody's mistake. */
const isBroken = (status?: string | null) => Boolean(status && status !== 'ok' && status !== 'unknown');

interface LoadedMembers {
  users: UserProfile[];
  userStats: Record<string, UserStats>;
}

/** AtCoder is optional, so nothing is shown for those who have no handle. */
function AtCoderLink({ handle }: { handle?: string | null }) {
  const url = getAtCoderProfileUrl(handle);
  if (!url) return null;
  return (
    <div className="flex items-center gap-1.5">
      <span className="font-bold text-violet-700 dark:text-violet-400 text-[10px]">AT:</span>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-violet-700 dark:text-violet-400 hover:text-violet-900 dark:hover:text-violet-300 underline font-medium inline-flex items-center gap-0.5"
      >
        {cleanAtCoderHandle(handle)} <ExternalLink className="w-2.5 h-2.5" />
      </a>
    </div>
  );
}

export default function AdminDashboard() {
  // The list from the last visit stays on screen while it is loaded again
  const [cached] = useState(() => getPageCache<LoadedMembers>('admin'));
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>(cached?.users ?? []);
  const [userStats, setUserStats] = useState<Record<string, UserStats>>(cached?.userStats ?? {});
  const [loading, setLoading] = useState(!cached);
  // Moving every student up a year must never work from an old list
  const [upToDate, setUpToDate] = useState(false);
  const entrance = useEntrance(!loading);
  const [syncingRankings, setSyncingRankings] = useState(false);
  const [progressing, setProgressing] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  // Filters & search
  const [userFilter, setUserFilter] = useState<'all' | 'issues' | 'active' | 'deactivated'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const router = useRouter();
  const supabase = createClient();

  const fetchData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    const { data: userProfile } = await supabase.from('users').select('*').eq('id', user.id).single();
    if (!userProfile || userProfile.role !== 'admin') {
      router.push('/login');
      return;
    }
    setProfile(userProfile);

    try {
      const allUsers = await fetchAllRows<UserProfile>((from, to) =>
        supabase.from('users').select('*').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to)
      );
      setUsers(allUsers);
      setUpToDate(true);

      // User stats for coding profile health tracking
      const stats = await fetchAllRows<UserStats>((from, to) =>
        supabase.from('user_stats').select('*').order('user_id', { ascending: true }).range(from, to)
      );
      const statsMap: Record<string, UserStats> = {};
      stats.forEach((s) => { statsMap[s.user_id] = s; });
      setUserStats(statsMap);
      setPageCache<LoadedMembers>('admin', { users: allUsers, userStats: statsMap }, user.id);
    } catch (e: any) {
      toast.error('Could not load everything', e?.message || 'Please refresh the page.');
    }

    setLoading(false);
  }, [supabase, router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /** `from`: what this page shows. Another admin may have decided differently in the meantime. */
  const handleApproval = async (id: string, status: ApprovalStatus, from: ApprovalStatus) => {
    const { data: changed, error } = await supabase
      .from('users')
      .update({ approval_status: status })
      .eq('id', id)
      .eq('approval_status', from)
      .select('id');
    if (error) {
      toast.error('Update Failed', error.message);
      return;
    }
    if (!changed?.length) {
      toast.warning('Nothing changed', 'Somebody else has changed this account in the meantime. The list is loaded again.');
      await fetchData();
      return;
    }
    if (status !== 'approved') {
      await supabase.from('user_stats').delete().eq('user_id', id);
    }
    toast.success(
      status === 'approved' ? 'User Approved' : status === 'rejected' ? 'User Rejected' : 'Status Updated',
      `Account status successfully set to ${status}.`
    );
    await fetchData();
  };

  const progressYear = async () => {
    const counts = countMoves(users);
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    if (total === 0) {
      toast.info('No Progression Needed', 'All active students are already in their appropriate academic year.');
      return;
    }
    const list = Object.entries(counts).map(([year, n]) => `Year ${year} to ${year === '4' ? 'Alumni' : `year ${Number(year) + 1}`}: ${n}`).join('\n');
    if (!confirm(`Move ${total} ${total === 1 ? 'student' : 'students'} up one year?\n\n${list}\n\nThis cannot be undone with one click.`)) return;

    const send = async (again: boolean) => {
      const res = await fetch('/api/admin/progress-year', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ counts, again }),
      });
      return { ok: res.ok, data: await res.json().catch(() => null) };
    };
    setProgressing(true);
    try {
      let answer = await send(false);
      if (answer.data?.refused === 'again' && confirm(`${answer.data.error} Move them up by another year?`)) answer = await send(true);
      if (answer.ok && answer.data) {
        toast.success('Progression Completed', `Successfully progressed ${answer.data.moved} students to their next academic year!`);
      } else {
        toast.error('Progression Failed', answer.data?.error || 'The server did not answer. Look at the years in the list before you try again.');
      }
    } catch {
      toast.error('Progression Failed', 'The server did not answer. Look at the years in the list before you try again.');
    }
    // The old numbers must not be used again, also when loading fails
    setUpToDate(false);
    await fetchData();
    setProgressing(false);
  };

  const handleCopyNotice = async (u: UserProfile, lcError?: string | null, cfError?: string | null) => {
    const text = `Hi ${u.full_name},
We noticed an issue syncing your coding profile on the OCD Dashboard:
${lcError ? `• LeetCode: ${lcError} (If private, please go to LeetCode > Settings > Privacy and set your profile & submission history to Public)` : ''}
${cfError ? `• Codeforces: ${cfError} (Please verify that your handle "${u.cf_handle || 'Not set'}" is correct and active)` : ''}
Please update your profile settings so your contest ratings and tasks can sync properly!`;

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error('Could not copy', 'The browser did not allow it.');
      return;
    }
    setCopiedUserId(u.id);
    setTimeout(() => setCopiedUserId(null), 3000);
  };

  const isIssueUser = useCallback((u: UserProfile) => {
    if (u.role === 'admin') return false;
    const stats = userStats[u.id];
    const lcClean = cleanLeetCodeHandle(u.lc_handle);
    const cfClean = cleanCodeforcesHandle(u.cf_handle);
    
    // Missing handles
    if (!lcClean || !cfClean) return true;
    
    // Explicit sync errors or private settings recorded in user_stats
    if (stats) {
      if (isBroken(stats.lc_status)) return true;
      if (isBroken(stats.cf_status)) return true;
    }
    return false;
  }, [userStats]);

  const pendingUsers = useMemo(() => users.filter(u => u.approval_status === 'pending'), [users]);
  const otherUsers = useMemo(() => users.filter(u => u.approval_status !== 'pending'), [users]);
  // List of approved users with API sync/privacy issues
  const issueUsers = useMemo(() => {
    return otherUsers.filter(u => u.approval_status === 'approved' && isIssueUser(u));
  }, [otherUsers, isIssueUser]);

  // Filtered users for the All Users table
  const filteredUsers = useMemo(() => {
    return otherUsers.filter(u => {
      // Tab filter
      if (userFilter === 'issues' && !isIssueUser(u)) return false;
      if (userFilter === 'active' && u.approval_status !== 'approved') return false;
      if (userFilter === 'deactivated' && u.approval_status !== 'rejected') return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = u.full_name?.toLowerCase().includes(q);
        const matchesEmail = u.email?.toLowerCase().includes(q);
        const matchesRoll = u.roll_number?.toLowerCase().includes(q);
        const matchesLC = u.lc_handle?.toLowerCase().includes(q);
        const matchesCF = u.cf_handle?.toLowerCase().includes(q);
        const matchesAT = u.atcoder_handle?.toLowerCase().includes(q);
        return matchesName || matchesEmail || matchesRoll || matchesLC || matchesCF || matchesAT;
      }

      return true;
    });
  }, [otherUsers, userFilter, searchQuery, isIssueUser]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
        <Navbar key="nav" />
        <AdminSkeleton />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pb-16 transition-colors duration-150">
      <Navbar key="nav" fullName={profile?.full_name} role="admin" />

      <main key="page" className={`max-w-6xl mx-auto px-4 sm:px-6 py-8 ${entrance}`}>
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-surface-900 dark:text-surface-100 tracking-tight">Admin Dashboard</h1>
            <p className="text-surface-500 dark:text-surface-400 text-sm mt-1">Manage user approvals, coding profile health, mentorship cohorts, and rankings.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchData()}
              className="btn-secondary text-xs flex items-center gap-1.5 py-2"
              title="Refresh all data"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* ─── SECTION 1: PROFILES WITH API / PRIVACY ISSUES ───────────────── */}
        {issueUsers.length > 0 && (
          <section className="mb-10">
            <div className="card border-amber-200 dark:border-amber-800/80 border-2 bg-gradient-to-br from-amber-50/70 via-white to-amber-50/40 dark:from-amber-950/40 dark:via-surface-900 dark:to-amber-950/20 p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-amber-100 dark:border-amber-900/40 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                      Coding Profiles Requiring Attention
                      <span className="px-2 py-0.5 rounded-full text-xs font-black bg-amber-200 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200">
                        {issueUsers.length} {issueUsers.length === 1 ? 'user' : 'users'}
                      </span>
                    </h2>
                    <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                      These student profiles cannot be synced automatically. Common reasons: <strong>LeetCode profile or submissions set to Private</strong>, invalid/missing handles, or Codeforces handle not found.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-3">
                {issueUsers.map((u) => {
                  const stats = userStats[u.id];
                  const lcClean = cleanLeetCodeHandle(u.lc_handle);
                  const cfClean = cleanCodeforcesHandle(u.cf_handle);
                  const lcUrl = getLeetCodeProfileUrl(u.lc_handle);
                  const cfUrl = getCodeforcesProfileUrl(u.cf_handle);

                  const lcHasIssue = !lcClean || isBroken(stats?.lc_status);
                  const cfHasIssue = !cfClean || isBroken(stats?.cf_status);

                  const lcReason = !lcClean 
                    ? (u.lc_handle ? 'Invalid / placeholder username' : 'Missing LeetCode handle') 
                    : (stats?.lc_error_msg || (stats?.lc_status === 'private_or_not_found' ? 'Profile is Private or username does not exist' : 'API sync error'));

                  const cfReason = !cfClean 
                    ? (u.cf_handle ? 'Invalid / placeholder username' : 'Missing Codeforces handle') 
                    : (stats?.cf_error_msg || 'Codeforces handle not found or private');

                  return (
                    <div 
                      key={u.id}
                      className="bg-white dark:bg-surface-850 rounded-xl p-4 border border-amber-200/80 dark:border-amber-900/40 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-surface-900 dark:text-surface-100 text-sm">{u.full_name}</span>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300">
                            Year {u.year || 'N/A'} • {u.branch || 'N/A'}
                          </span>
                          <span className="text-xs text-surface-400 dark:text-surface-500 font-mono">
                            {u.email}
                          </span>
                        </div>

                        {/* Platform Breakdown */}
                        <div className="grid sm:grid-cols-2 gap-2 mt-2.5 text-xs">
                          {/* LeetCode Status */}
                          <div className={`p-2 rounded-lg border ${lcHasIssue ? 'bg-amber-50/60 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200' : 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300'}`}>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                                LeetCode:
                              </span>
                              {lcUrl ? (
                                <a 
                                  href={lcUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-200 font-medium inline-flex items-center gap-0.5 underline"
                                >
                                  {lcClean || u.lc_handle} <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span className="text-surface-400 dark:text-surface-500 italic">Not set</span>
                              )}
                            </div>
                            {lcHasIssue ? (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 font-medium">
                                ⚠️ {lcReason}
                              </p>
                            ) : (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">
                                ✓ Verified ({stats?.lc_total_solved || 0} solved)
                              </p>
                            )}
                          </div>

                          {/* Codeforces Status */}
                          <div className={`p-2 rounded-lg border ${cfHasIssue ? 'bg-red-50/60 dark:bg-red-950/40 border-red-200 dark:border-red-800/80 text-red-900 dark:text-red-200' : 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300'}`}>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                                Codeforces:
                              </span>
                              {cfUrl ? (
                                <a 
                                  href={cfUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-200 font-medium inline-flex items-center gap-0.5 underline"
                                >
                                  {cfClean || u.cf_handle} <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span className="text-surface-400 dark:text-surface-500 italic">Not set</span>
                              )}
                            </div>
                            {cfHasIssue ? (
                              <p className="text-[11px] text-red-700 dark:text-red-300 mt-1 font-medium">
                                ⚠️ {cfReason}
                              </p>
                            ) : (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">
                                ✓ Verified (Rating: {stats?.cf_rating || 'Unrated'})
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        <button
                          onClick={() => handleCopyNotice(u, lcHasIssue ? lcReason : null, cfHasIssue ? cfReason : null)}
                          className="px-2.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 hover:bg-surface-50 dark:hover:bg-surface-700 text-xs font-semibold text-surface-700 dark:text-surface-200 flex items-center gap-1 transition-colors"
                          title="Copy student advice message to clipboard"
                        >
                          {copiedUserId === u.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span className="text-emerald-700 dark:text-emerald-300">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-surface-400 dark:text-surface-500" />
                              <span>Copy Notice</span>
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => router.push(`/profile?id=${u.id}`)}
                          className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1"
                          title="Edit user profile handles as admin"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Fix Handles
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ─── SECTION 2: ACCOUNT APPROVALS (PENDING USERS) ───────────────── */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-surface-900 dark:text-surface-100">
            <ShieldAlert className="text-amber-500 w-5 h-5" /> Account Approvals ({pendingUsers.length})
          </h2>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 font-semibold uppercase text-xs border-b border-surface-200 dark:border-surface-700">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Details (Year/Branch)</th>
                    <th className="px-4 py-3">Coding Handles</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
                  {pendingUsers.map(u => {
                    const lcClean = cleanLeetCodeHandle(u.lc_handle);
                    const cfClean = cleanCodeforcesHandle(u.cf_handle);
                    const lcUrl = getLeetCodeProfileUrl(u.lc_handle);
                    const cfUrl = getCodeforcesProfileUrl(u.cf_handle);

                    return (
                      <tr key={u.id} className="hover:bg-surface-50 dark:hover:bg-surface-800/50">
                        <td className="px-4 py-3 font-medium text-surface-900 dark:text-surface-100">{u.full_name}</td>
                        <td className="px-4 py-3 text-surface-500 dark:text-surface-400">{u.email}</td>
                        <td className="px-4 py-3 text-surface-500 dark:text-surface-400 text-xs">
                          {u.year && <span>Y: {u.year} </span>}
                          {u.branch && <span>B: {u.branch}</span>}
                          {u.roll_number && <div className="text-[11px] text-surface-400 dark:text-surface-500">Roll: {u.roll_number}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-amber-700 dark:text-amber-400">LC:</span>
                              {lcUrl ? (
                                <a 
                                  href={lcUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 underline inline-flex items-center gap-0.5 font-medium"
                                >
                                  {lcClean} <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                  Missing Handle
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-blue-700 dark:text-blue-400">CF:</span>
                              {cfUrl ? (
                                <a 
                                  href={cfUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline inline-flex items-center gap-0.5 font-medium"
                                >
                                  {cfClean} <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span className="text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/60 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                  Missing Handle
                                </span>
                              )}
                            </div>
                            <AtCoderLink handle={u.atcoder_handle} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2">
                            <button onClick={() => handleApproval(u.id, 'approved', 'pending')} className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/50 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors">
                              <CheckCircle className="w-4 h-4" /> Approve
                            </button>
                            <button onClick={() => handleApproval(u.id, 'rejected', 'pending')} className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-800/50 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors">
                              <XCircle className="w-4 h-4" /> Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {pendingUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-surface-400 dark:text-surface-500">No pending account approvals.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ─── SECTION 3: SYSTEM TOOLS ─────────────────────────────────────── */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-surface-900 dark:text-surface-100">
            <Shield className="text-brand-500 w-5 h-5" /> System Operations
          </h2>
          
          <div className="grid md:grid-cols-2 gap-4">
            {/* Sync Leaderboard */}
            <div className="card overflow-hidden p-6 border-emerald-200 dark:border-emerald-800/80 border-2 bg-emerald-50/30 dark:bg-emerald-950/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">Sync Leaderboard &amp; Cohort Tasks</h3>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" /> Auto-Sync: Daily at 4:00 AM IST
                  </span>
                </div>
                <p className="text-xs text-surface-600 dark:text-surface-400 mt-1 leading-relaxed">
                  Automatically runs every day at <strong>4:00 AM IST</strong> to roll out mentors&apos; scheduled questions and sync LeetCode &amp; Codeforces ratings, streaks, solved counts, and privacy status for all students.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-emerald-100 dark:border-emerald-900/40 flex items-center justify-between">
                <span className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">Manual on-demand sync</span>
                <button 
                  onClick={async () => {
                    if (!confirm('This will fetch stats from LeetCode & Codeforces for all users. It may take a minute.')) return;
                    setSyncingRankings(true);
                    try {
                      const res = await fetch('/api/leaderboard/sync', { method: 'POST' });
                      const data = await res.json().catch(() => null);
                      await fetchData();
                      if (!res.ok || !data) {
                        toast.error('Sync Failed', data?.error || 'The server did not finish. Please try again in a few minutes.');
                      } else if (data.errors && data.errors.length > 0) {
                        toast.error(
                          'Sync Encountered Errors',
                          `${data.errors.length} user(s) failed to update. Check server logs.`
                        );
                      } else if (data.partial) {
                        toast.warning('Not Finished Yet', 'The time was not enough for everybody. Press Sync Rankings Now again to go on with the others.');
                      } else if (data.issues && data.issues.length > 0) {
                        toast.warning(
                          'Sync Completed with Notices',
                          `${data.message}\n\nNotice: ${data.issues.length} profile(s) could not sync completely. Check the "Coding Profiles Requiring Attention" section above.`
                        );
                      } else {
                        toast.success('Sync Complete!', data.message || 'All user profiles and stats are up to date.');
                      }
                    } catch {
                      toast.error('Sync Failed', 'Failed to synchronize rankings. Please check your network connection.');
                    }
                    setSyncingRankings(false);
                  }}
                  disabled={syncingRankings}
                  className="btn-primary whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20 text-xs py-2"
                >
                  {syncingRankings ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Syncing…
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" /> Sync Rankings Now
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* End of Year Progression */}
            <div className="card overflow-hidden p-6 border-amber-200 dark:border-amber-800/80 border-2 bg-amber-50/30 dark:bg-amber-950/20 flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">End of Year Progression</h3>
                <p className="text-xs text-surface-600 dark:text-surface-400 mt-1 leading-relaxed">
                  Mass update student academic years. 1st &rarr; 2nd, 2nd &rarr; 3rd, 3rd &rarr; 4th, and 4th &rarr; <strong>&quot;Alumni&quot;</strong>. Admins and deactivated accounts are left out.
                </p>
              </div>
              <div className="mt-4 pt-4 border-t border-amber-100 dark:border-amber-900/40 flex items-center justify-between">
                <span className="text-xs text-amber-800 dark:text-amber-300 font-medium">Performs batch rollover</span>
                <button 
                  onClick={progressYear}
                  disabled={!upToDate || progressing}
                  className="btn-primary whitespace-nowrap bg-amber-500 hover:bg-amber-600 shadow-amber-500/20 text-xs py-2"
                >
                  {progressing && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Progress Academic Year
                </button>
              </div>
            </div>
          </div>
        </section>

        <EmailReminders />

        {/* ─── SECTION 4: ALL USERS WITH CODING STATUS ─────────────────────── */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2 text-surface-900 dark:text-surface-100">
              <Shield className="text-brand-500 w-5 h-5" /> All Members ({otherUsers.length})
            </h2>

            {/* Search Input */}
            <div className="relative min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-surface-400 dark:text-surface-500" />
              <input
                type="text"
                placeholder="Search name, roll, email, handle…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input-field pl-9 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="mb-4 overflow-x-auto scrollbar-none">
            <SegmentedControl
              ariaLabel="Filter members"
              value={userFilter}
              onChange={setUserFilter}
              pillClassName={FILTER_PILLS[userFilter]}
              activeClassName="text-white"
              items={[
                { key: 'all', label: `All (${otherUsers.length})` },
                { key: 'issues', label: <><AlertTriangle className="w-3.5 h-3.5" /> Issues ({issueUsers.length})</> },
                { key: 'active', label: `Active (${otherUsers.filter(u => u.approval_status === 'approved').length})` },
                { key: 'deactivated', label: `Deactivated (${otherUsers.filter(u => u.approval_status === 'rejected').length})` },
              ]}
            />
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 font-semibold uppercase text-xs border-b border-surface-200 dark:border-surface-700">
                  <tr>
                    <th className="px-4 py-3">Name &amp; Roll</th>
                    <th className="px-4 py-3">Year</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Coding Profiles</th>
                    <th className="px-4 py-3">Sync Status</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
                  {filteredUsers.map(u => {
                    const stats = userStats[u.id];
                    const lcClean = cleanLeetCodeHandle(u.lc_handle);
                    const cfClean = cleanCodeforcesHandle(u.cf_handle);
                    const lcUrl = getLeetCodeProfileUrl(u.lc_handle);
                    const cfUrl = getCodeforcesProfileUrl(u.cf_handle);

                    const lcIssue = !lcClean || isBroken(stats?.lc_status);
                    const cfIssue = !cfClean || isBroken(stats?.cf_status);
                    const hasAnyIssue = isIssueUser(u);

                    return (
                      <tr key={u.id} className={`hover:bg-surface-50 dark:hover:bg-surface-800/50 ${u.approval_status === 'rejected' ? 'opacity-60' : ''}`}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-surface-900 dark:text-surface-100">{u.full_name}</div>
                          {u.roll_number && (
                            <div className="text-[11px] text-surface-400 dark:text-surface-500 font-mono">{u.roll_number}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-surface-700 dark:text-surface-300 whitespace-nowrap">
                          {u.year === 'Alumni' ? '🎓 Alumni' : u.year || '—'}
                        </td>
                        <td className="px-4 py-3 text-surface-500 dark:text-surface-400 text-xs font-mono">{u.email}</td>
                        <td className="px-4 py-3 text-xs">
                          <div className="space-y-1">
                            {/* LeetCode link */}
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-amber-700 dark:text-amber-400 text-[10px]">LC:</span>
                              {lcUrl ? (
                                <a 
                                  href={lcUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 underline font-medium inline-flex items-center gap-0.5"
                                >
                                  {lcClean} <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 italic text-[11px]">Not set</span>
                              )}
                            </div>
                            {/* Codeforces link */}
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-blue-700 dark:text-blue-400 text-[10px]">CF:</span>
                              {cfUrl ? (
                                <a 
                                  href={cfUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 underline font-medium inline-flex items-center gap-0.5"
                                >
                                  {cfClean} <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : (
                                <span className="text-blue-600 dark:text-blue-400 italic text-[11px]">Not set</span>
                              )}
                            </div>
                            <AtCoderLink handle={u.atcoder_handle} />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {u.role === 'admin' ? (
                            <span className="text-surface-400 dark:text-surface-500 text-xs">—</span>
                          ) : hasAnyIssue ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                {lcIssue && cfIssue ? 'Both Failing' : lcIssue ? 'LC Private/Error' : 'CF Error/Missing'}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> Healthy
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            disabled={u.id === profile?.id}
                            title={u.id === profile?.id ? 'Another admin has to change your role' : undefined}
                            onChange={async (e) => {
                              const newRole = e.target.value;
                              if (!confirm(`Change role of ${u.full_name} to ${newRole}?`)) return;
                              try {
                                const { error } = await supabase.from('users').update({ role: newRole }).eq('id', u.id);
                                if (error) {
                                  toast.error(
                                    'Failed to Update Role',
                                    `${error.message}. Please make sure you have executed supabase/migration_common_mentor_and_target_year.sql in your Supabase SQL Editor.`
                                  );
                                } else {
                                  const change = (list: UserProfile[]) => list.map((item) => (item.id === u.id ? { ...item, role: newRole as UserProfile['role'] } : item));
                                  setUsers(change);
                                  const kept = getPageCache<LoadedMembers>('admin');
                                  if (kept) setPageCache<LoadedMembers>('admin', { ...kept, users: change(kept.users) });
                                  toast.success('Role Updated', `Successfully updated ${u.full_name}'s role to ${newRole}!`);
                                }
                              } catch (err: any) {
                                toast.error('Error Updating Role', err?.message || String(err));
                              }
                            }}
                            className={`text-[11px] font-bold rounded-lg px-2 py-1 uppercase cursor-pointer disabled:cursor-not-allowed border transition-all ${
                              u.role === 'admin'
                                ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                                : u.role === 'common_mentor'
                                ? 'bg-purple-100 text-purple-800 border-purple-300 font-black dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800'
                                : 'bg-surface-50 text-surface-700 border-surface-200 dark:bg-surface-850 dark:text-surface-200 dark:border-surface-700'
                            }`}
                          >
                            <option value="user" className="bg-white dark:bg-surface-850 text-surface-900 dark:text-surface-100">User</option>
                            <option value="common_mentor" className="bg-white dark:bg-surface-850 text-surface-900 dark:text-surface-100">Common Mentor</option>
                            <option value="admin" className="bg-white dark:bg-surface-850 text-surface-900 dark:text-surface-100">Admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => router.push(`/profile?id=${u.id}`)}
                              className="p-1.5 rounded-lg text-surface-500 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                              title="Edit profile & handles as admin"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {u.id === profile?.id ? null : u.approval_status === 'approved' ? (
                              <button
                                onClick={() => {
                                  if (confirm(`Deactivate ${u.full_name}? They will lose access to the dashboard.`)) {
                                    handleApproval(u.id, 'rejected', 'approved');
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-800/50 transition-all"
                              >
                                <ShieldAlert className="w-3 h-3" /> Deactivate
                              </button>
                            ) : u.approval_status === 'rejected' ? (
                              <button
                                onClick={() => {
                                  if (confirm(`Reactivate ${u.full_name}? They will regain access to the dashboard.`)) {
                                    handleApproval(u.id, 'approved', 'rejected');
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/50 transition-all"
                              >
                                <CheckCircle className="w-3 h-3" /> Reactivate
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-surface-400 dark:text-surface-500">
                        {searchQuery ? `No members matching "${searchQuery}"` : 'No members found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

/** Same shapes and sizes as the real page. */
function AdminSkeleton() {
  return (
    <main key="skeleton" className="page-in max-w-6xl mx-auto px-4 sm:px-6 py-8" aria-busy="true">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div className="space-y-2.5">
          <div className="w-52 h-7 skeleton" />
          <div className="w-64 sm:w-96 h-4 skeleton" />
        </div>
        <div className="w-24 h-9 skeleton" />
      </div>
      <div className="w-48 h-6 mb-4 skeleton" />
      <TableSkeleton rows={3} />
      <div className="w-44 h-6 mt-12 mb-4 skeleton" />
      <div className="grid md:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="card h-48 p-6 space-y-3">
            <div className="w-56 h-5 skeleton" />
            <div className="h-3.5 skeleton" />
            <div className="w-3/4 h-3.5 skeleton" />
          </div>
        ))}
      </div>
      <div className="w-44 h-6 mt-12 mb-4 skeleton" />
      <TableSkeleton rows={6} />
    </main>
  );
}

function TableSkeleton({ rows }: { rows: number }) {
  return (
    <div className="card overflow-hidden divide-y divide-surface-200 dark:divide-surface-800">
      <div className="h-10 bg-surface-100 dark:bg-surface-800" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-[60px] px-4 flex items-center gap-6">
          <div className="w-36 h-4 skeleton" />
          <div className="hidden sm:block w-48 h-3.5 skeleton" />
          <div className="ml-auto w-24 h-7 skeleton" />
        </div>
      ))}
    </div>
  );
}
