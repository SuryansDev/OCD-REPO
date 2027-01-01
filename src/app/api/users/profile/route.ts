import { NextRequest, NextResponse } from 'next/server';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, isWrongLink } from '@/lib/handles';
import { ATCODER_MIGRATION_HINT, isMissingAtCoderColumn } from '@/lib/server/setup';
import { visibleProfile } from '@/lib/server/profileAccess';
import { getViewer } from '@/lib/server/viewer';
import { forgetStats, syncSingleUserStats } from '@/lib/syncEngine';
import { invalidateProfileAnalytics } from '@/lib/profileAnalyticsCache';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

/** What the sync after a save may take, below maxDuration. */
const SYNC_MS = 45_000;

const HANDLES = [
  { field: 'lc_handle', platform: 'LeetCode', clean: cleanLeetCodeHandle },
  { field: 'cf_handle', platform: 'Codeforces', clean: cleanCodeforcesHandle },
  { field: 'atcoder_handle', platform: 'AtCoder', clean: cleanAtCoderHandle },
];

// GET /api/users/profile?id=... — any member's profile, contact details included
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;

  const id = new URL(request.url).searchParams.get('id') || access.viewer.profile.id;
  const { data: user, error } = await access.viewer.admin.from('users').select('*').eq('id', id).maybeSingle();
  if (error) console.error('[Profile API] Could not read the profile:', error.message);
  const visible = visibleProfile(access.viewer, user);
  if (!visible) return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
  return NextResponse.json({ user: visible }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  try {
    const access = await getViewer(request);
    if ('denied' in access) return access.denied;
    const { profile: user, isAdmin, admin: adminClient } = access.viewer;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const targetUserId = body.userId || user.id;

    // Check permission: editing own profile OR admin
    if (targetUserId !== user.id && !isAdmin) {
      return NextResponse.json({ error: 'Forbidden: Admin access required to alter other users' }, { status: 403 });
    }

    const FIELDS = ['lc_handle', 'cf_handle', 'atcoder_handle', 'contact_number'] as const;
    const isText = (value: unknown) => value === null || typeof value === 'string';
    if (typeof targetUserId !== 'string' || FIELDS.some((field) => body[field] !== undefined && !isText(body[field]))) {
      return NextResponse.json({ error: 'The profile has a value that is not text.' }, { status: 400 });
    }

    // Only what was sent: the rest stays as it is
    const updatePayload: Record<string, any> = {};
    for (const { field, platform, clean } of HANDLES) {
      if (body[field] === undefined) continue;
      const handle = clean(body[field]);
      updatePayload[field] = handle || null;
      if (isWrongLink(body[field], handle)) {
        return NextResponse.json({ error: `That is not the link of a ${platform} profile.` }, { status: 400 });
      }
    }
    if (body.contact_number !== undefined) updatePayload.contact_number = body.contact_number?.trim() || null;
    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: 'There is nothing to save.' }, { status: 400 });
    }

    const { data: before } = await adminClient.from('users').select('cf_handle, lc_handle').eq('id', targetUserId).maybeSingle();
    const save = () => adminClient.from('users').update(updatePayload).eq('id', targetUserId).select().single();
    let { data: updatedUser, error: updateError } = await save();

    // Everything else can be saved before add_atcoder_and_submissions.sql has been run
    let warning: string | undefined;
    if (isMissingAtCoderColumn(updateError)) {
      if (updatePayload.atcoder_handle) warning = ATCODER_MIGRATION_HINT;
      delete updatePayload.atcoder_handle;
      if (Object.keys(updatePayload).length === 0) return NextResponse.json({ error: ATCODER_MIGRATION_HINT }, { status: 500 });
      ({ data: updatedUser, error: updateError } = await save());
    }

    if (updateError || !updatedUser) {
      return NextResponse.json({ error: updateError?.message || 'Failed to update user profile' }, { status: 500 });
    }

    // Invalidate cached analytics & immediately trigger on-demand sync for this user
    invalidateProfileAnalytics(targetUserId);
    const isNew = (field: 'cf_handle' | 'lc_handle', clean: (raw?: string | null) => string) =>
      before !== null && clean(before[field]).toLowerCase() !== clean(updatedUser[field]).toLowerCase();
    await forgetStats(adminClient, targetUserId, {
      codeforces: isNew('cf_handle', cleanCodeforcesHandle),
      leetcode: isNew('lc_handle', cleanLeetCodeHandle),
    }).catch((err) => console.error(`[Profile API] Could not clear the old stats of ${targetUserId}:`, err));
    let syncResult = null;
    try {
      syncResult = await syncSingleUserStats(adminClient, targetUserId, Date.now() + SYNC_MS);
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
