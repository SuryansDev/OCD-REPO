import { describe, expect, it, vi } from 'vitest';
import { findMentors } from '@/components/dashboard/mentors';
import { getMenteeStats, pickNextTask } from '@/components/dashboard/taskGroups';
import { createFakeSupabase } from './fakeSupabase';

const viewer = vi.hoisted(() => ({ current: null as any }));
vi.mock('@/lib/server/viewer', () => ({ getViewer: async () => ({ viewer: viewer.current }) }));

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
let id = 0;
const task = (over: any) => ({ id: ++id, assigned_to: 'm', platform: 'CSES', problem_slug_or_id: String(id), assigned_date: '2026-12-01', status: 'Pending', completed_at: null, ...over });

describe('the inactive flag', () => {
  const flagged = (...tasks: any[]) => getMenteeStats([{ id: 'm' } as any], tasks).m.hasAlert;
  const solved = (h: number) => task({ status: 'Completed', created_at: hoursAgo(h + 5), completed_at: hoursAgo(h) });

  it.each([
    ['no tasks', [], false],
    ['a first task given just now', [task({ created_at: hoursAgo(1) })], false],
    ['everything solved long ago', [solved(200)], false],
    ['a new task after a quiet week', [solved(200), task({ created_at: hoursAgo(3) })], false],
    ['an old task, but active yesterday', [task({ created_at: hoursAgo(100) }), solved(20)], false],
    ['an old task and nothing solved since', [task({ created_at: hoursAgo(100) }), solved(80)], true],
    ['an old task and nothing ever solved', [task({ created_at: hoursAgo(49) })], true],
  ])('%s: %s', (_, tasks, expected) => expect(flagged(...(tasks as any[]))).toBe(expected));
});

describe('solve next', () => {
  const at = (assigned_date: string, over = {}) => task({ assigned_date, ...over }) as any;
  const next = (...tasks: any[]) => pickNextTask(tasks)?.assigned_date ?? null;

  it('picks the newest pending question, whatever the order', () => {
    expect(next(at('2026-12-20'), at('2026-12-28'), at('2026-12-10'), at('2026-12-29', { status: 'Completed' }))).toBe('2026-12-28');
  });
  it('picks the last one added when two share a day', () => {
    const [first, second] = [at('2026-12-28'), at('2026-12-28')];
    expect(pickNextTask([second, first])).toBe(second);
  });
  it('picks nothing when all are done or none exist', () => {
    expect(next(at('2026-12-20', { status: 'Completed' }))).toBeNull();
    expect(next()).toBeNull();
  });
});

describe('the mentor picker', () => {
  const mentor = (name: string, mentee_count: number, accepting = true) => ({ id: name, full_name: name, role: 'user', year: '3', mentee_count, accepting }) as any;
  const people = [mentor('Asha Rao', 4), mentor('Dev Shah', 0), mentor('Ravi Rao', 0, false), mentor('Mina Das', 1)];
  const ratings = new Map([['Asha Rao', { cf: 1500, lc: 0 }], ['Ravi Rao', { cf: 2100, lc: 0 }], ['Mina Das', { cf: 1200, lc: 0 }]]);
  const names = (search: string, sort: any) => findMentors(people, ratings, search, sort).map((m) => m.id);

  it('sorts by rating or by free time, with closed mentors last', () => {
    expect(names('', 'rating')).toEqual(['Asha Rao', 'Mina Das', 'Dev Shah', 'Ravi Rao']);
    expect(names('', 'free')).toEqual(['Dev Shah', 'Mina Das', 'Asha Rao', 'Ravi Rao']);
  });
  it('finds names in any word order', () => expect(names(' rao as', 'rating')).toEqual(['Asha Rao']));

  it('gets mentee counts and availability from the server, also before the migration', async () => {
    const { GET } = await import('@/app/api/dashboard/route');
    const user = (uid: string, accepting_mentees: boolean) => ({ id: uid, full_name: uid, role: 'user', year: '3', approval_status: 'approved', accepting_mentees });
    const db = createFakeSupabase({
      users: [user('me', true), user('a', true), user('b', false)], tasks: [], mentorship_requests: [],
      mentorships: [{ id: 1, mentor_id: 'a', mentee_id: 'x' }, { id: 2, mentor_id: 'a', mentee_id: 'y' }],
    });
    viewer.current = { profile: { id: 'me' }, admin: db };
    const load = async () => (await (await GET({} as any)).json()).users.map((u: any) => [u.id, u.mentee_count, u.accepting]);
    expect(await load()).toEqual([['a', 2, true], ['b', 0, false]]);

    // The missing column makes only that one query fail
    viewer.current.admin = {
      from: (table: string) => {
        const q = db.from(table);
        const eq = q.eq;
        q.eq = (k: string, v: any) => (k === 'accepting_mentees' ? Promise.resolve({ data: null, error: { message: 'no column' } }) : eq(k, v));
        return q;
      },
    };
    expect(await load()).toEqual([['a', 2, true], ['b', 0, true]]);
  });
});
