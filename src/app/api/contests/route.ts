import { NextRequest, NextResponse } from 'next/server';
import { getUpcomingContests } from '@/lib/contests';
import { getViewer } from '@/lib/server/viewer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// GET /api/contests — fetch upcoming & live contests from Codeforces, AtCoder, CodeChef, and LeetCode
export async function GET(request: NextRequest) {
  const access = await getViewer(request);
  if ('denied' in access) return access.denied;

  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get('refresh') === 'true';

  try {
    const data = await getUpcomingContests(forceRefresh);
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch upcoming contests' },
      { status: 500 }
    );
  }
}
