import { NextRequest, NextResponse } from 'next/server';
import { getViewer } from '@/lib/server/viewer';
import { recalculateStreakSafely } from '@/lib/syncEngine';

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

  const status = body.completed ? 'Completed' : 'Pending';
  const { data: changed, error } = await admin
    .from('tasks')
    .update({ status, completed_at: body.completed ? new Date().toISOString() : null })
    .eq('id', taskId)
    .eq('assigned_to', profile.id)
    .in('platform', SELF_CHECK_PLATFORMS)
    // Ticking it again in an old tab must not move the solve to today
    .neq('status', status)
    .select('id, status, completed_at')
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let task = changed;
  if (!task) {
    const { data: same, error: readError } = await admin
      .from('tasks')
      .select('id, status, completed_at')
      .eq('id', taskId)
      .eq('assigned_to', profile.id)
      .in('platform', SELF_CHECK_PLATFORMS)
      .maybeSingle();
    if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
    task = same;
  }
  if (!task) {
    return NextResponse.json({ error: 'Only your own CSES and YouTube tasks can be ticked off by hand.' }, { status: 403 });
  }

  const streak = await recalculateStreakSafely(admin, profile.id);
  return NextResponse.json({ task, streak });
}
