import { NextRequest, NextResponse } from 'next/server';
import { getDateOffsetIST } from '@/lib/dateUtils';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { getViewer } from '@/lib/server/viewer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/** How far back the list of tasks a mentor assigned goes. */
const ASSIGNED_TASKS_DAYS = 180;

// Mentors may contact their mentees. Everyone else only sees names and handles.
const MENTEE_COLUMNS = 'id, full_name, email, year, branch, roll_number, cf_handle, lc_handle';
const PUBLIC_COLUMNS = 'id, full_name, year, branch, cf_handle, lc_handle';

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

// GET /api/dashboard — everything the dashboard needs in one request
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile, admin } = access.viewer;

  try {
    const [myTasks, assignedTasks, mentees, mentors, users, pendingRequests, incomingRequests] = await Promise.all([
      fetchAllRows((from, to) =>
        admin.from('tasks').select('*').eq('assigned_to', profile.id).order('id', { ascending: false }).range(from, to)
      ),
      fetchAllRows((from, to) =>
        admin
          .from('tasks')
          .select(
            'id, assigned_by, assigned_to, platform, problem_slug_or_id, status, assigned_date, completed_at, created_at, assignee:users!tasks_assigned_to_fkey(id, full_name)'
          )
          .eq('assigned_by', profile.id)
          .gte('assigned_date', getDateOffsetIST(-ASSIGNED_TASKS_DAYS))
          .order('id', { ascending: false })
          .range(from, to)
      ),
      admin
        .from('mentorships')
        .select(`mentee:users!mentorships_mentee_id_fkey(${MENTEE_COLUMNS})`)
        .eq('mentor_id', profile.id)
        .then(unwrap),
      admin
        .from('mentorships')
        .select(`mentor:users!mentorships_mentor_id_fkey(${PUBLIC_COLUMNS})`)
        .eq('mentee_id', profile.id)
        .then(unwrap),
      fetchAllRows((from, to) =>
        admin
          .from('users')
          .select('id, full_name, role, year')
          .neq('id', profile.id)
          .eq('approval_status', 'approved')
          .neq('role', 'admin')
          .order('full_name', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      ),
      admin
        .from('mentorship_requests')
        .select('*, mentor:users!mentorship_requests_mentor_id_fkey(full_name)')
        .eq('mentee_id', profile.id)
        .eq('status', 'pending')
        .then(unwrap),
      admin
        .from('mentorship_requests')
        .select(`id, mentee_id, mentor_id, status, created_at, mentee:users!mentorship_requests_mentee_id_fkey(${MENTEE_COLUMNS})`)
        .eq('mentor_id', profile.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .then(unwrap),
    ]);

    return NextResponse.json(
      {
        profile,
        myTasks,
        assignedTasks,
        mentees: (mentees as any[]).map((m) => m.mentee).filter(Boolean),
        mentors: (mentors as any[]).map((m) => m.mentor).filter(Boolean),
        users,
        pendingRequests,
        incomingRequests,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    console.error('[Dashboard API] Error:', err);
    return NextResponse.json({ error: 'Could not load your dashboard.' }, { status: 500 });
  }
}
