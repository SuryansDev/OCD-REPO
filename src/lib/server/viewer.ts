import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createAdminSupabaseClient } from '../supabase/admin';
import type { UserProfile } from '../types';

/** Supabase client that acts as the signed-in user, limited by the database's access rules. */
export function createRouteClient(request: NextRequest) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder',
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          } catch {
            // Refreshed cookies are written by the middleware instead.
          }
        },
      },
    }
  );
}

export interface Viewer {
  profile: UserProfile;
  isAdmin: boolean;
  isCommonMentor: boolean;
  /** Bypasses the database's access rules: every route must check permissions itself. */
  admin: ReturnType<typeof createAdminSupabaseClient>;
}

/**
 * The approved, signed-in user making this request, or the error to return.
 * Pending and deactivated accounts are turned away.
 */
export async function getViewer(request: NextRequest): Promise<{ viewer: Viewer } | { denied: NextResponse }> {
  const { data: { user }, error } = await createRouteClient(request).auth.getUser();
  if (error || !user) {
    return { denied: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const admin = createAdminSupabaseClient();
  const { data: profile, error: profileError } = await admin.from('users').select('*').eq('id', user.id).maybeSingle();
  if (profileError) {
    console.error('[Auth] Could not read the profile:', profileError.message);
    return { denied: NextResponse.json({ error: 'The server could not check your account.' }, { status: 503 }) };
  }
  const isAdmin = profile?.role === 'admin';
  if (!profile || (!isAdmin && profile.approval_status !== 'approved')) {
    return { denied: NextResponse.json({ error: 'Your account is not approved yet.' }, { status: 403 }) };
  }
  return { viewer: { profile, isAdmin, isCommonMentor: profile.role === 'common_mentor', admin } };
}

/** True for scheduled jobs that present CRON_SECRET. */
export function isCronRequest(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const params = new URL(request.url).searchParams;
  return (
    request.headers.get('authorization') === `Bearer ${secret}` ||
    [
      request.headers.get('x-cron-secret'),
      request.headers.get('x-cron-key'),
      params.get('cron_secret'),
      params.get('key'),
    ].includes(secret)
  );
}
