import { NextRequest, NextResponse } from 'next/server';
import { getViewer } from '@/lib/server/viewer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * GET /api/tasks/mentees
 *
 * Fetches all tasks assigned to the authenticated mentor's mentees,
 * regardless of whether the question was assigned by this mentor,
 * a common mentor, or an administrator.
 */
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile: user, admin: adminClient } = access.viewer;


  // Find all mentees of this mentor
  const { data: mentorships, error: mentorError } = await adminClient
    .from('mentorships')
    .select('mentee_id')
    .eq('mentor_id', user.id);

  if (mentorError) {
    return NextResponse.json({ error: mentorError.message }, { status: 500 });
  }

  const menteeIds = (mentorships || []).map((m: any) => m.mentee_id);

  if (menteeIds.length === 0) {
    return NextResponse.json({ tasks: [], count: 0 });
  }

  // Paginate tasks for these mentees so cohorts exceeding 1,000 tasks are never truncated by Supabase
  const PAGE_SIZE = 1000;
  let allTasks: any[] = [];
  let from = 0;
  let joinSupported = true;

  while (true) {
    const query = joinSupported
      ? adminClient
          .from('tasks')
          .select(`
            id,
            assigned_by,
            assigned_to,
            platform,
            problem_slug_or_id,
            status,
            assigned_date,
            completed_at,
            created_at,
            assignee:users!tasks_assigned_to_fkey(id, full_name, email, year, branch, roll_number),
            assigner:users!tasks_assigned_by_fkey(id, full_name, role)
          `)
          .in('assigned_to', menteeIds)
          .order('id', { ascending: true })
          .range(from, from + PAGE_SIZE - 1)
      : adminClient
          .from('tasks')
          .select('*')
          .in('assigned_to', menteeIds)
          .order('id', { ascending: true })
          .range(from, from + PAGE_SIZE - 1);

    const { data: batch, error: batchError } = await query;

    if (batchError) {
      // Later pages worked with it before, so there it is another problem
      if (joinSupported && from === 0) {
        joinSupported = false;
        continue;
      }
      return NextResponse.json({ error: batchError.message }, { status: 500 });
    }

    allTasks.push(...(batch || []));
    if (!batch || batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  allTasks.sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  return NextResponse.json(
    { tasks: allTasks, count: allTasks.length },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      },
    }
  );
}
