import { NextRequest, NextResponse } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/contests/route';
import { getUpcomingContests } from '@/lib/contests';
import { getViewer } from '@/lib/server/viewer';

vi.mock('@/lib/server/viewer', () => ({ getViewer: vi.fn() }));
const get = () => GET(new NextRequest('http://localhost/api/contests?refresh=true'));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('is for approved accounts, and asks no judge for anybody else', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const status of [401, 403]) {
    vi.mocked(getViewer).mockResolvedValue({ denied: NextResponse.json({}, { status }) });
    expect((await get()).status).toBe(status);
  }
  expect(fetch).not.toHaveBeenCalled();
});

it('has live contests first, the one that ends soonest on top, and names with every letter', async () => {
  const now = Math.floor(Date.now() / 1000);
  const contest = (id: number, start: number, hours: number) => ({ id, name: `Round ${id}`, phase: start < 0 ? 'CODING' : 'BEFORE', startTimeSeconds: now + start, durationSeconds: hours * 3600, type: 'CF' });
  const row = `<tr><td><time>${new Date((now + 90_000) * 1000).toISOString()}</time></td><td><a href="/contests/abc1">Cup &#128640; &#x110000;</a></td><td>02:00</td><td>-</td></tr>`;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('codeforces')) return Response.json({ status: 'OK', result: [contest(1, -7200, 10), contest(2, -3600, 2), contest(3, 7200, 2), contest(4, 3600, 9)] });
    if (url.includes('atcoder.jp')) return new Response(`<div id="contest-table-upcoming"><table><tbody>${row}</tbody></table></div>`);
    return new Response('', { status: 500 });
  }));
  const { contests } = await getUpcomingContests(true);
  expect(contests.map((c) => c.id)).toEqual(['cf-2', 'cf-1', 'cf-4', 'cf-3', 'ac-abc1']);
  expect(contests[4].name).toBe('Cup 🚀 &#x110000;');
});
