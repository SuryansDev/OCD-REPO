import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useIsomorphicLayoutEffect } from '@/components/motion/useIsomorphicLayoutEffect';
import { CONFETTI_MS } from '@/components/Confetti';
import { toast } from '@/components/Toast';
import { listenToExtension, sendToExtension } from '@/lib/bridge/messages';
import { EMPTY_DASHBOARD, getDashboardCache, setDashboardCache, type DashboardData } from '@/lib/dashboardCache';
import { createClient } from '@/lib/supabase/client';
import type { SheetSchedule, Task } from '@/lib/types';
import { fromCache, fromServer } from './dashboardData';
import { createBusyIds, createLoadOrder, createSwitchSaver } from './inOrder';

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

/** The rows that wait for the server, and a way to run something for one of them. */
function useBusyIds<T>() {
  const [busy, setBusy] = useState<ReadonlySet<T>>(new Set());
  const [run] = useState(() => createBusyIds<T>(setBusy));
  return [busy, run] as const;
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
  const [deletingScheduledIds, whileDeletingScheduled] = useBusyIds<number>();
  const [busyRequestIds, whileAnswering] = useBusyIds<number>();
  const [busySheetIds, whileChangingSheet] = useBusyIds<number>();
  const [, whileRemovingMentee] = useBusyIds<string>();
  const confettiTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The newest data, so an action that waited for the server never writes back old rows
  const latest = useRef(data);
  const update = useCallback((change: Partial<DashboardData> | ((now: DashboardData) => Partial<DashboardData>)) => {
    const patch = typeof change === 'function' ? change(latest.current) : change;
    latest.current = { ...latest.current, ...patch };
    setData(latest.current);
    setDashboardCache(patch, latest.current.profile?.id);
  }, []);

  const [order] = useState(() => ({ core: createLoadOrder(), mentees: createLoadOrder(), board: createLoadOrder() }));
  /** For what an action changed here: a load that read the rows before it must not undo it. */
  const change = useCallback(
    (how: (now: DashboardData) => Partial<DashboardData>) => {
      order.core.changed();
      update(how);
    },
    [order, update]
  );
  // The database could not save it, so it would come back with every refresh of this visit
  const promotionSeen = useRef(false);

  const celebrate = useCallback(() => {
    clearTimeout(confettiTimer.current);
    setShowConfetti(true);
    confettiTimer.current = setTimeout(() => setShowConfetti(false), CONFETTI_MS);
  }, []);
  useEffect(() => () => clearTimeout(confettiTimer.current), []);

  /** Tasks, people and requests. Returns null when they could not be loaded. */
  const loadCore = useCallback(async (): Promise<any> => {
    const load = order.core.start();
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
      if (!load.isOld()) setLoadFailed(true);
      return null;
    }
    const arrived = load.arrive();
    if (arrived === 'again') return loadCore();
    if (arrived === 'drop') return core;

    setLoadFailed(false);
    update((now) => ({
      // Someone else signed in since the last load: none of the other lists are theirs
      ...(now.profile && now.profile.id !== core.profile.id ? EMPTY_DASHBOARD : {}),
      ...fromServer(promotionSeen.current ? { ...core, profile: { ...core.profile, just_promoted: false } } : core, schedule, sheets),
    }));
    setLoading(false);
    return core;
  }, [order, router, update]);

  const loadMenteeTasks = useCallback(
    async (hasMentees: boolean) => {
      const load = order.mentees.start();
      const result = hasMentees ? await getJson('/api/tasks/mentees') : { tasks: [] };
      if (result && load.arrive() === 'show') update({ menteeAllTasks: result.tasks || [] });
    },
    [order, update]
  );

  const refresh = useCallback(async () => {
    const core = await loadCore();
    if (!core) return null;

    const boardLoad = order.board.start();
    const [, board] = await Promise.all([
      loadMenteeTasks(core.mentees.length > 0),
      // Also hands out today's scheduled and sheet questions if nobody has visited yet
      getJson('/api/leaderboard/sync'),
    ]);
    if (board) {
      if (boardLoad.arrive() === 'show') {
        update({ leaderboardData: board.stats || [], latestContests: board.latest_contests || {}, week: board.week || null });
      }
      if (board.rolled_out > 0) {
        const fresh = await loadCore();
        await loadMenteeTasks(core.mentees.length > 0);
        return fresh || core;
      }
    }
    return core;
  }, [loadCore, loadMenteeTasks, order, update]);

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
      change((now) => ({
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
    await whileChangingSheet(sheet.id, async () => {
      try {
        await send('/api/sheets', 'PATCH', { id: sheet.id, action });
        await refresh();
        const done = { pause: 'Paused', resume: 'Resumed', cancel: 'Stopped' }[action];
        toast.info(`Sheet ${done}`, `CP-31 ${sheet.rating} was ${done.toLowerCase()}.`);
      } catch (e: any) {
        toast.error('Could Not Update the Sheet', e.message);
      }
    });
  };

  const deleteScheduledTask = (id: number) =>
    whileDeletingScheduled(id, async () => {
      try {
        await send(`/api/tasks/schedule?id=${id}`, 'DELETE');
        change((now) => ({ scheduledTasks: now.scheduledTasks.filter((t) => t.id !== id) }));
        toast.info('Scheduled Task Cancelled', 'The scheduled question was cancelled.');
      } catch (e: any) {
        toast.error('Failed to Cancel', e.message);
      }
    });

  const requestMentor = async (mentorId: string) => {
    const { profile } = latest.current;
    if (!profile) return false;
    const requests = () => supabase.from('mentorship_requests');
    const { data: existing, error: lookupError } = await requests()
      .select('id, status')
      .eq('mentor_id', mentorId)
      .eq('mentee_id', profile.id)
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
      // They may have accepted since this page was loaded
      if (!(await loadCore()) || latest.current.myMentors.some((mentor) => mentor.id === mentorId)) {
        toast.info('Already Connected', 'This mentor has already accepted your request.');
        return false;
      }
      // Left over from a mentorship that has ended. Students may delete it, but not reopen it
      const { error } = await requests().delete().eq('id', existing.id);
      if (error) {
        toast.error('Failed to Send Request', error.message);
        return false;
      }
    }

    const { error } = existing?.status === 'rejected'
      ? await requests().update({ status: 'pending' }).eq('id', existing.id)
      : await requests().insert({ mentor_id: mentorId, mentee_id: profile.id, status: 'pending' });
    if (error) {
      toast.error('Failed to Send Request', error.message);
      return false;
    }
    await loadCore();
    toast.success('Request Sent!', 'Your mentorship request was sent to the mentor.');
    return true;
  };

  const acceptRequest = (requestId: number, menteeId: string, menteeName: string) =>
    whileAnswering(requestId, async () => {
      const { profile } = latest.current;
      if (!profile) return;
      const { error } = await supabase
        .from('mentorships')
        .upsert(
          { mentor_id: profile.id, mentee_id: menteeId },
          { onConflict: 'mentor_id,mentee_id', ignoreDuplicates: true }
        );
      if (error) {
        toast.error('Could Not Accept Request', error.message);
        return;
      }
      const { error: statusError } = await supabase
        .from('mentorship_requests')
        .update({ status: 'approved' })
        .eq('id', requestId);
      if (statusError) {
        // The request stays in the list, and accepting it twice does no harm
        await refresh();
        toast.warning('Request Still Open', `${menteeName} is in your cohort, but the request could not be closed. Please press Accept again.`);
        return;
      }
      change((now) => ({ incomingRequests: now.incomingRequests.filter((r) => r.id !== requestId) }));
      await refresh();
      toast.success('Mentee Accepted!', `${menteeName} is now in your cohort.`);
    });

  const declineRequest = async (requestId: number, menteeName: string) => {
    if (!confirm(`Are you sure you want to decline ${menteeName}'s mentorship request?`)) return;
    await whileAnswering(requestId, async () => {
      const { error } = await supabase.from('mentorship_requests').update({ status: 'rejected' }).eq('id', requestId);
      if (error) {
        toast.error('Could Not Decline Request', error.message);
      } else {
        change((now) => ({ incomingRequests: now.incomingRequests.filter((r) => r.id !== requestId) }));
        toast.info('Request Declined', `Mentorship request from ${menteeName} was declined.`);
      }
    });
  };

  const cancelMyRequest = async (requestId: number) => {
    if (!confirm('Are you sure you want to cancel this mentorship request?')) return;
    await whileAnswering(requestId, async () => {
      const { error } = await supabase.from('mentorship_requests').delete().eq('id', requestId);
      if (error) {
        toast.error('Could Not Cancel Request', error.message);
      } else {
        change((now) => ({ pendingRequests: now.pendingRequests.filter((r) => r.id !== requestId) }));
        toast.info('Request Cancelled', 'Mentorship request was successfully cancelled.');
      }
    });
  };

  const removeMentee = async (menteeId: string, menteeName: string) => {
    if (!confirm(`Are you sure you want to remove ${menteeName} from your cohort? This will delete the mentorship link.`)) return;
    await whileRemovingMentee(menteeId, async () => {
      const { profile } = latest.current;
      if (!profile) return;
      const { data: deleted, error } = await supabase
        .from('mentorships')
        .delete()
        .eq('mentor_id', profile.id)
        .eq('mentee_id', menteeId)
        .select();
      if (error || !deleted?.length) {
        toast.error('Failed to Remove Mentee', error?.message || 'The database refused the change.');
        return;
      }

      // Lets the student send a new request later. If it fails, requestMentor clears it then
      await supabase.from('mentorship_requests').delete().eq('mentor_id', profile.id).eq('mentee_id', menteeId);

      change((now) => ({ myMentees: now.myMentees.filter((m) => m.id !== menteeId) }));
      refresh();
      toast.success('Mentee Removed', `${menteeName} was removed from your cohort.`);
    });
  };

  const showAccepting = (accepting: boolean) =>
    change((now) => ({ profile: now.profile && { ...now.profile, accepting_mentees: accepting } }));
  const [saveAccepting] = useState(() =>
    createSwitchSaver<boolean>(
      async (accepting) => {
        const { profile } = latest.current;
        if (!profile) return null;
        const { error } = await supabase.from('users').update({ accepting_mentees: accepting }).eq('id', profile.id);
        // A load may have read the row while this was being saved
        order.core.changed();
        return error?.message ?? null;
      },
      (stored, message) => {
        showAccepting(stored);
        toast.error('Could Not Save', message);
      }
    )
  );
  const setAccepting = (accepting: boolean) => {
    const { profile } = latest.current;
    if (!profile) return;
    showAccepting(accepting);
    saveAccepting(accepting, profile.accepting_mentees !== false);
  };

  const acknowledgePromotion = async () => {
    const { profile } = latest.current;
    if (!profile) return;
    promotionSeen.current = true;
    change((now) => ({ profile: now.profile && { ...now.profile, just_promoted: false } }));
    const { error } = await supabase.from('users').update({ just_promoted: false }).eq('id', profile.id);
    if (error) console.warn('The promotion message will show once more on the next visit:', error.message);
  };

  return {
    ...data,
    loading,
    loadFailed,
    syncing,
    showConfetti,
    togglingTaskId,
    deletingScheduledIds,
    busyRequestIds,
    busySheetIds,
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
