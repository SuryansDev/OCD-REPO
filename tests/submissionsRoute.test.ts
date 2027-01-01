import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/submissions/route';
import { getViewer } from '@/lib/server/viewer';
import { reportSubmission, TOO_MANY_WAITING } from '@/lib/submissions';

vi.mock('@/lib/server/viewer', () => ({ getViewer: vi.fn() }));
vi.mock('@/lib/submissions', async (original) => ({
  ...(await original<typeof import('@/lib/submissions')>()),
  reportSubmission: vi.fn(),
}));

const report = { platform: 'Codeforces', problem_id: '1800A', submission_id: '12', verdict: 'AC' };
const post = (body: string = JSON.stringify(report)) => POST(new NextRequest('http://localhost/api/submissions', { method: 'POST', body }));
const profile = { id: 'me' };

describe('POST /api/submissions', () => {
  beforeEach(() => {
    vi.mocked(getViewer).mockResolvedValue({ viewer: { profile, admin: 'db' } } as any);
    vi.mocked(reportSubmission).mockReset().mockResolvedValue({ status: 'confirmed' } as any);
  });

  it('reports for whoever is signed in', async () => {
    const res = await post(JSON.stringify({ ...report, user_id: 'somebody else' }));
    expect([res.status, await res.json()]).toEqual([200, { status: 'confirmed' }]);
    expect(reportSubmission).toHaveBeenCalledWith('db', profile, report);
  });

  it('refuses strangers and broken reports', async () => {
    expect((await post('not json')).status).toBe(400);
    expect((await post('{}')).status).toBe(400);
    vi.mocked(getViewer).mockResolvedValue({ denied: NextResponse.json({}, { status: 401 }) });
    expect((await post()).status).toBe(401);
    expect(reportSubmission).not.toHaveBeenCalled();
  });

  it('says when to try again later, and keeps other errors to itself', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(reportSubmission).mockRejectedValueOnce(new Error(TOO_MANY_WAITING));
    expect((await post()).status).toBe(429);
    vi.mocked(reportSubmission).mockRejectedValueOnce(new Error('secret detail'));
    const res = await post();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});
