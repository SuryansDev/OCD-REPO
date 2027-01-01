import { NextRequest, NextResponse } from 'next/server';
import { getViewer } from '@/lib/server/viewer';
import { progressYears } from '@/lib/yearProgress';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

const REFUSED = {
  changed: 'Nobody was moved: the list has changed since this page was loaded. Look at the new numbers and try again.',
  again: 'Nobody was moved: most students were moved up a short time ago.',
};

// POST /api/admin/progress-year — { counts, again? }: moves every approved student up one year
export async function POST(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;
  if (!access.viewer.isAdmin) return NextResponse.json({ error: 'Admin only' }, { status: 403 });

  const body = await request.json().catch(() => null);
  if (!body?.counts || typeof body.counts !== 'object') return NextResponse.json({ error: 'counts is required' }, { status: 400 });

  try {
    const result = await progressYears(access.viewer.admin, body.counts, body.again === true);
    if ('refused' in result) return NextResponse.json({ error: REFUSED[result.refused], refused: result.refused }, { status: 409 });
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[Progress year] Error:', err);
    return NextResponse.json({ error: 'Nobody was moved: the database did not accept the change. Please try again.' }, { status: 500 });
  }
}
