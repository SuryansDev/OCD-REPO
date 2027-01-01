import { NextRequest, NextResponse } from 'next/server';
import { getViewer } from '@/lib/server/viewer';
import { recalculateUserStreak } from '@/lib/syncEngine';

export const dynamic = 'force-dynamic';

const SELF_CHECK_PLATFORMS = ['YouTube', 'CSES'];

// POST /api/tasks/self-check — tick or untick one of my CSES / YouTube tasks.
// Codeforces, LeetCode and AtCoder tasks can only be completed by verification.
export async function POST(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile, admin } = access.viewer;

  const body = await request.json().catch(() => null);
  const taskId = Number(body?.taskId);
  if (!Number.isInteger(taskId) || typeof body?.completed !== 'boolean') {
    return NextResponse.json({ error: 'taskId and completed are required' }, { status: 400 });
  }

  const { data: task, error } = await admin
    .from('tasks')
    .update({
      status: body.completed ? 'Completed' : 'Pending',
      completed_at: body.completed ? new Date().toISOString() : null,
    })
    .eq('id', taskId)
    .eq('assigned_to', profile.id)
    .in('platform', SELF_CHECK_PLATFORMS)
    .select('id, status, completed_at')
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!task) {
    return NextResponse.json({ error: 'Only your own CSES and YouTube tasks can be ticked off by hand.' }, { status: 403 });
  }

  const streak = await recalculateUserStreak(admin, profile.id).catch(() => null);
  return NextResponse.json({ task, streak });
}
