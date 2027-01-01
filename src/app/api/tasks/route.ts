import { NextRequest, NextResponse } from 'next/server';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { rollOutDueTasks } from '@/lib/syncEngine';
import { getViewer } from '@/lib/server/viewer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// GET /api/tasks — roll out any due tasks and return tasks assigned to user
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile: user, admin: adminClient } = access.viewer;

  // Trigger rollout of any scheduled tasks that became due today (IST) or earlier
  try {
    await rollOutDueTasks(adminClient);
  } catch (err) {
    console.error('[Tasks API] Rollout check error:', err);
  }

  try {
    const tasks = await fetchAllRows((from, to) =>
      adminClient
        .from('tasks')
        .select('*')
        .eq('assigned_to', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
    );
    return NextResponse.json({ tasks });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/tasks — the same as /api/tasks/schedule, which also assigns for today
export { POST } from './schedule/route';
