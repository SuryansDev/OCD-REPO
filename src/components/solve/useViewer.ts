import { useCallback, useEffect, useState } from 'react';
import { getDashboardCache } from '@/lib/dashboardCache';
import type { Task, UserProfile } from '@/lib/types';

/** Who is solving and what they still have to do. */
export function useViewer() {
  const [viewer, setViewer] = useState<{ profile: UserProfile; tasks: Task[] } | null>(null);

  const load = useCallback(async () => {
    const data = await fetch('/api/dashboard', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    if (data?.profile) {
      setViewer({ profile: data.profile, tasks: data.myTasks || [] });
      return;
    }
    // Better the last known profile than no check of the handle
    const cached = getDashboardCache();
    if (cached?.profile) setViewer((now) => now || { profile: cached.profile!, tasks: cached.myTasks });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { viewer, reload: load };
}
