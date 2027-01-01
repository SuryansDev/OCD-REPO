import { NextRequest, NextResponse } from 'next/server';
import { parseTaskLink } from '@/lib/taskParser';
import { getTodayIST, getDateOffsetIST } from '@/lib/dateUtils';
import { rollOutDueTasks } from '@/lib/syncEngine';
import { describeTaskError } from '@/lib/server/setup';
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

  const { data: tasks, error } = await adminClient
    .from('tasks')
    .select('*')
    .eq('assigned_to', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ tasks: tasks || [] });
}

// POST /api/tasks — bulk create tasks for all mentees or target year (or schedule if scheduled_date is provided)
export async function POST(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile: user, admin: adminClient } = access.viewer;

  const userRole = user.role || 'user';
  const isCommonMentorOrAdmin = userRole === 'common_mentor' || userRole === 'admin';

  const body = await request.json().catch(() => ({}));
  const { link, scheduled_date, target_year } = body;

  if (!link) {
    return NextResponse.json({ error: 'link is required' }, { status: 400 });
  }

  const parsed = parseTaskLink(link);
  if (!parsed) {
    return NextResponse.json(
      { error: 'Could not parse link. Ensure it is a valid Codeforces, LeetCode, CSES, or YouTube link.' },
      { status: 400 }
    );
  }

  let targetStudentIds: string[] = [];
  const normalizedTargetYear = target_year ? String(target_year).trim() : null;

  if (normalizedTargetYear) {
    if (!isCommonMentorOrAdmin) {
      return NextResponse.json(
        { error: 'Only Common Mentors and Admins can assign questions to an entire year.' },
        { status: 403 }
      );
    }

    let studentQuery = adminClient
      .from('users')
      .select('id')
      .neq('role', 'admin')
      .eq('approval_status', 'approved');

    if (normalizedTargetYear !== 'all') {
      studentQuery = studentQuery.eq('year', normalizedTargetYear);
    }

    const { data: students, error: studentError } = await studentQuery;
    if (studentError || !students?.length) {
      return NextResponse.json(
        { error: `No approved students found in ${normalizedTargetYear === 'all' ? 'any year' : 'Year ' + normalizedTargetYear}.` },
        { status: 400 }
      );
    }
    targetStudentIds = students.map((s) => s.id);
  } else {
    // Standard mentor cohort
    const { data: mentorships, error: msError } = await adminClient
      .from('mentorships')
      .select('mentee_id')
      .eq('mentor_id', user.id);

    if (msError || !mentorships?.length) {
      return NextResponse.json(
        { error: 'No mentees found. Add mentees to your cohort first.' },
        { status: 400 }
      );
    }
    targetStudentIds = mentorships.map((m) => m.mentee_id);
  }

  const todayIST = getTodayIST();
  const targetDate = scheduled_date ? String(scheduled_date).trim() : todayIST;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    return NextResponse.json({ error: 'Invalid scheduled_date format. Must be YYYY-MM-DD.' }, { status: 400 });
  }

  if (targetDate < todayIST) {
    return NextResponse.json({ error: 'Scheduled date cannot be in the past.' }, { status: 400 });
  }

  const maxDateIST = getDateOffsetIST(30);
  if (targetDate > maxDateIST) {
    return NextResponse.json({ error: 'You can only schedule questions up to 1 month (30 days) in advance.' }, { status: 400 });
  }

  // If a future date within 30 days was requested, route to scheduled_tasks
  if (targetDate > todayIST) {

    // Check if identical task is already scheduled
    let dupQuery = adminClient
      .from('scheduled_tasks')
      .select('id')
      .eq('mentor_id', user.id)
      .eq('platform', parsed.platform)
      .eq('problem_slug_or_id', parsed.problemSlugOrId)
      .eq('scheduled_date', targetDate)
      .eq('status', 'pending');

    if (normalizedTargetYear) {
      dupQuery = dupQuery.eq('target_year', normalizedTargetYear);
    }

    const { data: existingSched } = await dupQuery.limit(1);
    if (existingSched && existingSched.length > 0) {
      return NextResponse.json({
        error: `This question is already scheduled for ${targetDate}.`
      }, { status: 400 });
    }

    const insertPayload: any = {
      mentor_id: user.id,
      platform: parsed.platform,
      problem_slug_or_id: parsed.problemSlugOrId,
      scheduled_date: targetDate,
      status: 'pending',
    };

    if (normalizedTargetYear) {
      insertPayload.target_year = normalizedTargetYear;
    }

    let { data: scheduledTask, error: schedError } = await adminClient
      .from('scheduled_tasks')
      .insert(insertPayload)
      .select()
      .single();

    // Fallback: If target_year column does not exist yet in DB schema, encode in problem_slug_or_id
    if (schedError && normalizedTargetYear && (schedError.code === 'PGRST204' || schedError.message?.includes('target_year'))) {
      insertPayload.problem_slug_or_id = `${parsed.problemSlugOrId}::year:${normalizedTargetYear}`;
      delete insertPayload.target_year;

      const retry = await adminClient
        .from('scheduled_tasks')
        .insert(insertPayload)
        .select()
        .single();

      scheduledTask = retry.data;
      schedError = retry.error;
    }

    if (schedError) {
      return NextResponse.json(
        { error: describeTaskError(schedError, parsed.platform, 'Failed to schedule task') },
        { status: 500 }
      );
    }

    const targetLabel = normalizedTargetYear
      ? (normalizedTargetYear === 'all' ? 'all students' : `Year ${normalizedTargetYear} students`)
      : 'your cohort';

    return NextResponse.json({
      success: true,
      scheduled: true,
      message: `Question scheduled for ${targetDate}. It will roll out automatically to ${targetLabel} on that day!`,
      scheduledTask,
    });
  }

  // Immediate assignment for today (IST)
  const uniqueStudentIds = Array.from(new Set(targetStudentIds)).filter(Boolean);

  // Query existing tasks for these students on todayIST
  const { data: existingTasks } = await adminClient
    .from('tasks')
    .select('assigned_to')
    .in('assigned_to', uniqueStudentIds)
    .eq('platform', parsed.platform)
    .eq('problem_slug_or_id', parsed.problemSlugOrId)
    .eq('assigned_date', todayIST);

  const alreadyAssignedSet = new Set((existingTasks || []).map((t: any) => t.assigned_to));
  const studentsToAssign = uniqueStudentIds.filter((id) => !alreadyAssignedSet.has(id));

  if (studentsToAssign.length === 0) {
    return NextResponse.json({
      success: true,
      message: 'This question was already assigned to the selected students for today.',
      count: 0,
    });
  }

  const taskRows = studentsToAssign.map((studentId) => ({
    assigned_by: user.id,
    assigned_to: studentId,
    platform: parsed.platform,
    problem_slug_or_id: parsed.problemSlugOrId,
    status: 'Pending',
    assigned_date: todayIST,
  }));

  const { data: tasks, error: insertError } = await adminClient
    .from('tasks')
    .insert(taskRows)
    .select();

  if (insertError) {
    return NextResponse.json(
      { error: describeTaskError(insertError, parsed.platform, 'Failed to create tasks') },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: `Created ${tasks.length} task(s) for today`,
    count: tasks.length,
  });
}
