import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useIsomorphicLayoutEffect } from '@/components/motion/useIsomorphicLayoutEffect';
import { toast } from '@/components/Toast';
import { listenToExtension, sendToExtension } from '@/lib/bridge/messages';
import { EMPTY_DASHBOARD, getDashboardCache, setDashboardCache, type DashboardData } from '@/lib/dashboardCache';
import { createClient } from '@/lib/supabase/client';
import type { SheetSchedule, Task } from '@/lib/types';
import { mergeDuplicateTasks } from './taskGroups';

const AUTO_VERIFY_EVERY_MS = 10 * 60 * 1000;
const AUTO_VERIFY_KEY = 'ocd_last_auto_verify';

const getJson = (url: string) =>
  fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

async function send(url: string, method: string, body?: unknown): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      cache: 'no-store',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Could not reach the server. Please try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data;
}

/** At most one automatic check per student every 10 minutes. */
function claimAutoVerify(userId: string): boolean {
  try {
    const key = `${AUTO_VERIFY_KEY}:${userId}`;
    if (Date.now() - Number(localStorage.getItem(key) || 0) < AUTO_VERIFY_EVERY_MS) return false;
    localStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** Loads everything the dashboard shows and holds the actions that change it. */
export function useDashboard() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [data, setData] = useState(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [togglingTaskId, setTogglingTaskId] = useState<number | null>(null);
  const [deletingScheduledId, setDeletingScheduledId] = useState<number | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<number | null>(null);
  const [busySheetId, setBusySheetId] = useState<number | null>(null);
  const confettiTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The newest data, so an action that waited for the server never writes back old rows
  const latest = useRef(data);
  const update = useCallback((change: Partial<DashboardData> | ((now: DashboardData) => Partial<DashboardData>)) => {
    const patch = typeof change === 'function' ? change(latest.current) : change;
    latest.current = { ...latest.current, ...patch };
    setData(latest.current);
    setDashboardCache(patch);
  }, []);

  const celebrate = useCallback(() => {
    clearTimeout(confettiTimer.current);
    setShowConfetti(true);
    confettiTimer.current = setTimeout(() => setShowConfetti(false), 4500);
  }, []);
  useEffect(() => () => clearTimeout(confettiTimer.current), []);

  /** Tasks, people and requests. Returns null when they could not be loaded. */
  const loadCore = useCallback(async () => {
    const [res, schedule, sheets] = await Promise.all([
      fetch('/api/dashboard', { cache: 'no-store' }).catch(() => null),
      getJson('/api/tasks/schedule'),
      getJson('/api/sheets'),
    ]);
    if (res?.status === 401) {
      router.push('/login');
      return null;
    }
    const core = res?.ok ? await res.json().catch(() => null) : null;
    if (!core) {
      setLoadFailed(true);
      return null;
    }

    setLoadFailed(false);
    update({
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
    });
    setLoading(false);
    return core;
  }, [router, update]);

  const loadMenteeTasks = useCallback(
    async (hasMentees: boolean) => {
      const result = hasMentees ? await getJson('/api/tasks/mentees') : { tasks: [] };
      if (result) update({ menteeAllTasks: result.tasks || [] });
    },
    [update]
  );

  const refresh = useCallback(async () => {
    const core = await loadCore();
    if (!core) return null;

    const [, board] = await Promise.all([
      loadMenteeTasks(core.mentees.length > 0),
      // Also hands out today's scheduled and sheet questions if nobody has visited yet
      getJson('/api/leaderboard/sync'),
    ]);
    if (board) {
      update({ leaderboardData: board.stats || [], latestContests: board.latest_contests || {}, week: board.week || null });
      if (board.rolled_out > 0) {
        const fresh = await loadCore();
        await loadMenteeTasks(core.mentees.length > 0);
        return fresh || core;
      }
    }
    return core;
  }, [loadCore, loadMenteeTasks, update]);

  // Before the first paint, so coming back never flashes the skeleton
  useIsomorphicLayoutEffect(() => {
    const cached = getDashboardCache();
    if (cached?.profile) {
      latest.current = { ...EMPTY_DASHBOARD, ...cached };
      setData(latest.current);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let left = false;

    (async () => {
      const core = await refresh();
      const canVerify = core?.myTasks.some(
        (t: Task) => t.status === 'Pending' && ['Codeforces', 'LeetCode', 'AtCoder'].includes(t.platform)
      );
      if (left || !canVerify || !claimAutoVerify(core.profile.id)) return;

      // Quietly pick up anything solved since the last visit
      const result = await send('/api/verify', 'POST').catch(() => null);
      if (!left && result?.verifiedCount > 0) {
        celebrate();
        toast.success('Submissions Verified!', result.message);
        refresh();
      }
    })();

    return () => {
      left = true;
    };
  }, [refresh, celebrate]);

  // The extension reports solves by itself, also those made on the judges' own pages
  useEffect(() => {
    const stop = listenToExtension((message) => {
      if (message.type !== 'synced' || message.completed <= 0) return;
      celebrate();
      toast.success(message.completed === 1 ? 'Assignment Completed!' : `${message.completed} Assignments Completed!`, 'Your solves were synced automatically.');
      refresh();
    });
    // It reports nothing before a page of this site has said hello
    sendToExtension({ type: 'hello' });
    return stop;
  }, [celebrate, refresh]);

  // Back from a solve page to a copy the browser kept: it may be out of date
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [refresh]);

  const verify = async () => {
    setSyncing(true);
    try {
      const result = await send('/api/verify', 'POST');
      if (result.outcome === 'verified') {
        celebrate();
        toast.success('Submissions Verified!', result.message);
        refresh();
      } else if (result.outcome === 'unavailable') {
        toast.warning('Platform Not Responding', result.message);
      } else if (result.outcome === 'attention') {
        toast.warning('Check Your Handles', result.message);
      } else {
        toast.info('Nothing New Yet', result.message);
      }
    } catch (e: any) {
      toast.error('Verification Failed', e.message);
    }
    setSyncing(false);
  };

  const toggleSelfCheck = async (task: Task) => {
    if (togglingTaskId !== null) return;
    const completed = task.status !== 'Completed';
    setTogglingTaskId(task.id);
    try {
      const { task: saved, streak } = await send('/api/tasks/self-check', 'POST', { taskId: task.id, completed });
      update((now) => ({
        myTasks: now.myTasks.map((t) => (t.id === saved.id ? { ...t, ...saved } : t)),
        leaderboardData: now.leaderboardData.map((entry) =>
          streak && entry.user_id === now.profile?.id ? { ...entry, ...streak } : entry
        ),
      }));
      if (completed) {
        celebrate();
        toast.success('Assignment Completed!', 'Great job! Keep up the momentum.');
      } else {
        toast.info('Assignment Marked Pending', 'Task has been moved back to pending.');
      }
    } catch (e: any) {
      toast.error('Task Update Failed', e.message);
    }
    setTogglingTaskId(null);
  };

  /** Assigns one question today or on a later date. */
  const assignQuestion = async (link: string, date: string, targetYear: string) => {
    try {
      const result = await send('/api/tasks/schedule', 'POST', {
        link,
        scheduled_date: date,
        target_year: targetYear || undefined,
      });
      await refresh();
      toast.success('Task Assigned!', result.message);
      return true;
    } catch (e: any) {
      toast.error('Assignment Failed', e.message);
      return false;
    }
  };

  /** Starts one or more CP-31 ratings, one question a day from each. */
  const startSheets = async (link: string, ratings: number[], startDate: string, targetYear: string) => {
    try {
      const result = await send('/api/sheets', 'POST', {
        link,
        ratings,
        start_date: startDate,
        target_year: targetYear || undefined,
      });
      await refresh();
      toast.success(result.started.length === 1 ? 'Sheet Scheduled!' : 'Sheets Scheduled!', result.message);
      return true;
    } catch (e: any) {
      toast.error('Could Not Schedule the Sheet', e.message);
      loadCore(); // someone else may have started it since this page loaded
      return false;
    }
  };

  const changeSheet = async (sheet: SheetSchedule, action: 'pause' | 'resume' | 'cancel') => {
    if (action === 'cancel' && !confirm(`Stop CP-31 ${sheet.rating}? Questions already assigned stay with the students.`)) return;
    setBusySheetId(sheet.id);
    try {
      await send('/api/sheets', 'PATCH', { id: sheet.id, action });
      await refresh();
      const done = { pause: 'Paused', resume: 'Resumed', cancel: 'Stopped' }[action];
      toast.info(`Sheet ${done}`, `CP-31 ${sheet.rating} was ${done.toLowerCase()}.`);
    } catch (e: any) {
      toast.error('Could Not Update the Sheet', e.message);
    }
    setBusySheetId(null);
  };

  const deleteScheduledTask = async (id: number) => {
    setDeletingScheduledId(id);
    try {
      await send(`/api/tasks/schedule?id=${id}`, 'DELETE');
      update((now) => ({ scheduledTasks: now.scheduledTasks.filter((t) => t.id !== id) }));
      toast.info('Scheduled Task Cancelled', 'The scheduled question was cancelled.');
    } catch (e: any) {
      toast.error('Failed to Cancel', e.message);
    }
    setDeletingScheduledId(null);
  };

  const requestMentor = async (mentorId: string) => {
    if (!data.profile) return false;
    const { data: existing, error: lookupError } = await supabase
      .from('mentorship_requests')
      .select('id, status')
      .eq('mentor_id', mentorId)
      .eq('mentee_id', data.profile.id)
      .maybeSingle();

    if (lookupError) {
      toast.error('Request Check Failed', lookupError.message);
      return false;
    }
    if (existing?.status === 'pending') {
      toast.warning('Request Pending', 'You already have a pending request with this mentor.');
      return false;
    }
    if (existing?.status === 'approved') {
      toast.info('Already Connected', 'This mentor has already accepted your request.');
      return false;
    }

    const { error } = existing
      ? await supabase.from('mentorship_requests').update({ status: 'pending' }).eq('id', existing.id)
      : await supabase
          .from('mentorship_requests')
          .insert({ mentor_id: mentorId, mentee_id: data.profile.id, status: 'pending' });
    if (error) {
      toast.error('Failed to Send Request', error.message);
      return false;
    }
    await loadCore();
    toast.success('Request Sent!', 'Your mentorship request was sent to the mentor.');
    return true;
  };

  const acceptRequest = async (requestId: number, menteeId: string, menteeName: string) => {
    if (!data.profile) return;
    setBusyRequestId(requestId);
    const { error } = await supabase
      .from('mentorships')
      .upsert(
        { mentor_id: data.profile.id, mentee_id: menteeId },
        { onConflict: 'mentor_id,mentee_id', ignoreDuplicates: true }
      );
    if (error) {
      toast.error('Could Not Accept Request', error.message);
    } else {
      const { error: statusError } = await supabase
        .from('mentorship_requests')
        .update({ status: 'approved' })
        .eq('id', requestId);
      if (statusError) console.warn('Could not update request status:', statusError);
      update((now) => ({ incomingRequests: now.incomingRequests.filter((r) => r.id !== requestId) }));
      await refresh();
      toast.success('Mentee Accepted!', `${menteeName} is now in your cohort.`);
    }
    setBusyRequestId(null);
  };

  const declineRequest = async (requestId: number, menteeName: string) => {
    if (!confirm(`Are you sure you want to decline ${menteeName}'s mentorship request?`)) return;
    setBusyRequestId(requestId);
    const { error } = await supabase.from('mentorship_requests').update({ status: 'rejected' }).eq('id', requestId);
    if (error) {
      toast.error('Could Not Decline Request', error.message);
    } else {
      update((now) => ({ incomingRequests: now.incomingRequests.filter((r) => r.id !== requestId) }));
      toast.info('Request Declined', `Mentorship request from ${menteeName} was declined.`);
    }
    setBusyRequestId(null);
  };

  const cancelMyRequest = async (requestId: number) => {
    if (!confirm('Are you sure you want to cancel this mentorship request?')) return;
    setBusyRequestId(requestId);
    const { error } = await supabase.from('mentorship_requests').delete().eq('id', requestId);
    if (error) {
      toast.error('Could Not Cancel Request', error.message);
    } else {
      update((now) => ({ pendingRequests: now.pendingRequests.filter((r) => r.id !== requestId) }));
      toast.info('Request Cancelled', 'Mentorship request was successfully cancelled.');
    }
    setBusyRequestId(null);
  };

  const removeMentee = async (menteeId: string, menteeName: string) => {
    if (!data.profile) return;
    if (!confirm(`Are you sure you want to remove ${menteeName} from your cohort? This will delete the mentorship link.`)) return;

    const { data: deleted, error } = await supabase
      .from('mentorships')
      .delete()
      .eq('mentor_id', data.profile.id)
      .eq('mentee_id', menteeId)
      .select();
    if (error || !deleted?.length) {
      toast.error('Failed to Remove Mentee', error?.message || 'The database refused the change.');
      return;
    }

    // Lets the student send a new request later
    await supabase.from('mentorship_requests').delete().eq('mentor_id', data.profile.id).eq('mentee_id', menteeId);

    update((now) => ({ myMentees: now.myMentees.filter((m) => m.id !== menteeId) }));
    refresh();
    toast.success('Mentee Removed', `${menteeName} was removed from your cohort.`);
  };

  const setAccepting = async (accepting: boolean) => {
    const { profile } = latest.current;
    if (!profile) return;
    update({ profile: { ...profile, accepting_mentees: accepting } });
    const { error } = await supabase.from('users').update({ accepting_mentees: accepting }).eq('id', profile.id);
    if (error) {
      update((now) => ({ profile: now.profile && { ...now.profile, accepting_mentees: !accepting } }));
      toast.error('Could Not Save', error.message);
    }
  };

  const acknowledgePromotion = async () => {
    if (!data.profile) return;
    update({ profile: { ...data.profile, just_promoted: false } });
    await supabase.from('users').update({ just_promoted: false }).eq('id', data.profile.id);
  };

  return {
    ...data,
    loading,
    loadFailed,
    syncing,
    showConfetti,
    togglingTaskId,
    deletingScheduledId,
    busyRequestId,
    busySheetId,
    refresh,
    verify,
    toggleSelfCheck,
    assignQuestion,
    startSheets,
    changeSheet,
    deleteScheduledTask,
    requestMentor,
    acceptRequest,
    declineRequest,
    cancelMyRequest,
    removeMentee,
    setAccepting,
    acknowledgePromotion,
  };
}
