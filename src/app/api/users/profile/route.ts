import { NextRequest, NextResponse } from 'next/server';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle } from '@/lib/handles';
import { ATCODER_MIGRATION_HINT, isMissingAtCoderColumn } from '@/lib/server/setup';
import { getViewer } from '@/lib/server/viewer';
import { syncSingleUserStats } from '@/lib/syncEngine';
import { invalidateProfileAnalytics } from '@/lib/profileAnalyticsCache';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// GET /api/users/profile?id=... — any member's profile, contact details included
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;

  const id = new URL(request.url).searchParams.get('id') || access.viewer.profile.id;
  const { data: user, error } = await access.viewer.admin.from('users').select('*').eq('id', id).maybeSingle();
  if (error) console.error('[Profile API] Could not read the profile:', error.message);
  if (!user) return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
  return NextResponse.json({ user }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  try {
    const access = await getViewer(request);
    if ('denied' in access) return access.denied;
    const { profile: user, isAdmin, admin: adminClient } = access.viewer;

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const targetUserId = body.userId || user.id;

    // Check permission: editing own profile OR admin
    if (targetUserId !== user.id && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden: Admin access required to alter other users' }, { status: 403 });
    }

    const cleanedLc = cleanLeetCodeHandle(body.lc_handle) || null;
    const cleanedCf = cleanCodeforcesHandle(body.cf_handle) || null;
    const cleanedContact = body.contact_number !== undefined
      ? (String(body.contact_number).trim() || null)
      : undefined;

    const updatePayload: Record<string, any> = {
      lc_handle: cleanedLc,
      cf_handle: cleanedCf,
    };
    if (cleanedContact !== undefined) {
      updatePayload.contact_number = cleanedContact;
    }
    if (body.atcoder_handle !== undefined) {
      updatePayload.atcoder_handle = cleanAtCoderHandle(String(body.atcoder_handle ?? '')) || null;
    }

    const save = () => adminClient.from('users').update(updatePayload).eq('id', targetUserId).select().single();
    let { data: updatedUser, error: updateError } = await save();

    // Everything else can be saved before add_atcoder_and_submissions.sql has been run
    let warning: string | undefined;
    if (isMissingAtCoderColumn(updateError)) {
      if (updatePayload.atcoder_handle) warning = ATCODER_MIGRATION_HINT;
      delete updatePayload.atcoder_handle;
      ({ data: updatedUser, error: updateError } = await save());
    }

    if (updateError || !updatedUser) {
      return NextResponse.json({ error: updateError?.message || 'Failed to update user profile' }, { status: 500 });
    }

    // Invalidate cached analytics & immediately trigger on-demand sync for this user
    invalidateProfileAnalytics(targetUserId);
    let syncResult = null;
    try {
      syncResult = await syncSingleUserStats(adminClient, targetUserId);
    } catch (syncErr: any) {
      console.error(`[Profile API] Error syncing user stats for ${targetUserId}:`, syncErr);
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
      sync: syncResult,
      warning,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}
