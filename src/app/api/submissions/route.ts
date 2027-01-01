import { NextRequest, NextResponse } from 'next/server';
import { getViewer } from '@/lib/server/viewer';
import { readSubmissionReport, reportSubmission, TOO_MANY_WAITING } from '@/lib/submissions';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

// POST /api/submissions — the extension saw one of my submissions: ask the judge, then count it
export async function POST(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  const { profile, admin } = access.viewer;

  const report = readSubmissionReport(await request.json().catch(() => null));
  if (!report) {
    return NextResponse.json({ error: 'platform, problem_id, submission_id and verdict are required.' }, { status: 400 });
  }

  try {
    return NextResponse.json(await reportSubmission(admin, profile, report));
  } catch (err: any) {
    if (err?.message === TOO_MANY_WAITING) return NextResponse.json({ error: TOO_MANY_WAITING }, { status: 429 });
    console.error('[Submissions API] Error:', err);
    return NextResponse.json({ error: 'Could not save this submission. Please try again.' }, { status: 500 });
  }
}
