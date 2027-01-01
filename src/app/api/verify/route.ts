import { NextRequest, NextResponse } from 'next/server';
import { getViewer } from '@/lib/server/viewer';
import { recalculateStreakSafely } from '@/lib/syncEngine';
import { describeVerification, verifyUserTasks } from '@/lib/verification';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

// POST /api/verify — check my pending tasks against Codeforces, LeetCode and AtCoder
export async function POST(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile, admin } = access.viewer;

  try {
    const { completed, checks } = await verifyUserTasks(admin, profile);

    let streak = null;
    let hasSelfCheckTasks = false;
    if (completed.length > 0) {
      streak = await recalculateStreakSafely(admin, profile.id);
    } else if (checks.length === 0) {
      const { count } = await admin
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('assigned_to', profile.id)
        .eq('status', 'Pending');
      hasSelfCheckTasks = (count || 0) > 0;
    }

    return NextResponse.json({
      verifiedCount: completed.length,
      streak,
      ...describeVerification(completed.length, checks, hasSelfCheckTasks),
    });
  } catch (err: any) {
    console.error('[Verify API] Error:', err);
    return NextResponse.json({ error: 'Could not save your progress. Please try again.' }, { status: 500 });
  }
}
