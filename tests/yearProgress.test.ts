import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/admin/progress-year/route';
import { countMoves, nextYear } from '@/lib/yearProgress';
import { createFakeSupabase } from './fakeSupabase';

const access = vi.hoisted(() => ({ current: null as any }));
vi.mock('@/lib/server/viewer', () => ({ getViewer: async () => access.current }));

const person = (id: string, year: string | null, over = {}) => ({
  id, year, email: `${id}@nitkkr.ac.in`, full_name: id, role: 'user', approval_status: 'approved', just_promoted: false, ...over,
}) as any;
const everybody = () => [
  person('a', '1'), person('b', '2'), person('c', '3'), person('d', '4'),
  person('mentor', '3', { role: 'common_mentor' }),
  person('old', 'Alumni'), person('boss', '2', { role: 'admin' }),
  person('out', '1', { approval_status: 'rejected' }), person('new', '1', { approval_status: 'pending' }),
];
const years = (db: any) => Object.fromEntries(db.tables.users.map((u: any) => [u.id, u.year]));
const AFTER = { a: '2', b: '3', c: '4', d: 'Alumni', mentor: '4', old: 'Alumni', boss: '2', out: '1', new: '1' };

const press = async (db: any, body: any, isAdmin = true) => {
  access.current = { viewer: { profile: { id: 'boss' }, isAdmin, admin: db } };
  const res = await POST({ json: async () => body } as any);
  return { status: res.status, body: await res.json() };
};

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));

describe('moving everybody up a year', () => {
  it('reads every way a year was written', () => {
    expect(['1', '1st', 'Year 2', '3rd Year', '4', 'Alumni', '', null, '2027', '5'].map(nextYear)).toEqual(['2', '2', '3', '4', 'Alumni', null, null, null, null, null]);
    expect(countMoves(everybody())).toEqual({ '1': 1, '2': 1, '3': 2, '4': 1 });
  });

  it('moves approved students only, and marks them', async () => {
    const db = createFakeSupabase({ users: everybody() });
    expect(await press(db, { counts: countMoves(everybody()) })).toEqual({ status: 200, body: { moved: 5 } });
    expect(years(db)).toEqual(AFTER);
    expect(db.tables.users.filter((u: any) => u.just_promoted).map((u: any) => u.id)).toEqual(['a', 'b', 'c', 'd', 'mentor']);
    expect(db.tables.users.find((u: any) => u.id === 'mentor')?.role).toBe('common_mentor');
  });

  it('does nothing when it is pressed a second time', async () => {
    const db = createFakeSupabase({ users: everybody() });
    const old = { counts: countMoves(everybody()) };
    await press(db, old);
    // In another tab that still shows the old numbers
    expect(await press(db, old)).toMatchObject({ status: 409, body: { refused: 'changed' } });
    // On the page that was loaded again
    const now = { counts: countMoves(db.tables.users as any) };
    expect(await press(db, now)).toMatchObject({ status: 409, body: { refused: 'again' } });
    expect(years(db)).toEqual(AFTER);
    expect((await press(db, { ...now, again: true })).status).toBe(200);
  });

  it('is one change, so a failure moves nobody', async () => {
    const db = createFakeSupabase({ users: everybody() });
    db.failNext('users.upsert');
    expect((await press(db, { counts: countMoves(everybody()) })).status).toBe(500);
    expect(years(db)).toEqual(years({ tables: { users: everybody() } }));
    expect(db.calls.filter((c) => c === 'users.upsert')).toHaveLength(1);
  });

  it('works while the database still wants every column in every row, and only then sends them', async () => {
    const full = { branch: 'CSE', contact_number: '98', roll_number: '1', cf_handle: 'cf', lc_handle: 'lc' };
    const db = createFakeSupabase({ users: [person('a', '1', full)] });
    const sent: any[] = [];
    const from = db.from;
    db.from = ((table: string) => {
      const query: any = from(table);
      const upsert = query.upsert;
      query.upsert = (rows: any[], options: any) => {
        sent.push(rows[0]);
        return 'branch' in rows[0] ? upsert.call(query, rows, options) : Promise.resolve({ data: null, error: { code: '23502', message: 'null value in column "branch"' } });
      };
      return query;
    }) as any;
    expect((await press(db, { counts: { '1': 1 } })).body).toEqual({ moved: 1 });
    expect(sent).toHaveLength(2);
    expect(sent[0]).not.toHaveProperty('cf_handle');
    expect(db.tables.users[0]).toMatchObject({ ...full, year: '2' });
  });

  it('works before the column just_promoted exists, and with more than 1,000 students', async () => {
    const users = Array.from({ length: 1200 }, (_, n) => {
      const { just_promoted, ...row } = person(`s${String(n).padStart(4, '0')}`, '1');
      return row;
    });
    const db = createFakeSupabase({ users }, { missingColumns: { users: ['just_promoted'] } });
    expect((await press(db, { counts: { '1': 1200 } })).body).toEqual({ moved: 1200 });
    expect(new Set(Object.values(years(db)))).toEqual(new Set(['2']));
  });

  it('is for admins', async () => {
    const db = createFakeSupabase({ users: everybody() });
    expect((await press(db, { counts: countMoves(everybody()) }, false)).status).toBe(403);
    expect((await press(db, null)).status).toBe(400);
    expect(db.calls).toEqual([]);
  });
});
