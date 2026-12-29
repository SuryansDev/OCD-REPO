import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stepDateString } from '@/lib/dateUtils';
import { isStreakAtRisk } from '@/lib/reminders';
import { computeStreak as computeFromTasks, FREEZES_START } from '@/lib/streaks';
import { expireStreaks } from '@/lib/syncEngine';
import { createFakeSupabase, solvedAt } from './fakeSupabase';

/** Day 0 is the first day freezes work. */
const day = (n: number) => stepDateString(FREEZES_START, n);
const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i));

const noon = (n: number) => `${day(n)}T12:00:00+05:30`;
const computeStreak = (solved: string[], today: string) => computeFromTasks(solvedAt(solved), today);

describe('streak freezes', () => {
  it('covers one missed day with the freeze everyone starts with, without counting it', () => {
    const s = computeStreak([day(0), day(1), day(3)], day(3));
    expect(s).toMatchObject({ current: 3, freezes: 0, keptDays: { [day(2)]: 'freeze' } });
  });

  it('ends the streak when the freezes run out', () => {
    expect(computeStreak([day(0), day(1)], day(3)).current).toBe(2);
    expect(computeStreak([day(0), day(1)], day(4)).current).toBe(0);
    expect(computeStreak([day(0), day(1), day(4)], day(4)).current).toBe(1);
  });

  it('does not use one for today, which is not over', () => {
    expect(computeStreak([day(0)], day(1))).toMatchObject({ current: 1, freezes: 1, keptDays: {} });
  });

  it('earns one every 7 days with a solve, and keeps at most 2', () => {
    expect(computeStreak(days(0, 5), day(5))).toMatchObject({ freezes: 1, daysToNextFreeze: 1 });
    expect(computeStreak(days(0, 6), day(6))).toMatchObject({ freezes: 2, daysToNextFreeze: null });
    expect(computeStreak(days(0, 40), day(40))).toMatchObject({ current: 41, freezes: 2, daysToNextFreeze: null });
  });

  it('many tasks in one day are still one day', () => {
    expect(computeStreak(Array(20).fill(day(0)), day(0))).toMatchObject({ freezes: 1, daysToNextFreeze: 6 });
  });

  it('gives the freeze back when a late solve arrives', () => {
    expect(computeStreak([day(0), day(2)], day(2)).freezes).toBe(0);
    expect(computeStreak([day(0), day(2), day(1)], day(2))).toMatchObject({ current: 3, freezes: 1, keptDays: {} });
  });

  it('spends no freeze while there is no streak to save', () => {
    expect(computeStreak([], day(30))).toMatchObject({ current: 0, freezes: 1, lastSolveDate: null });
  });

  it('leaves days before the start as they were', () => {
    expect(computeStreak([day(-4), day(-2), day(-1), day(0)], day(0))).toMatchObject({ current: 3, freezes: 1, keptDays: {} });
    expect(computeStreak([day(-3)], day(-2)).freezes).toBe(0);
  });

  it('only warns by email when no freeze is left, also after a frozen day', () => {
    const at = { current_streak: 5, last_solve_date: day(0) };
    expect(isStreakAtRisk({ ...at, safe_today: true }, day(0))).toBe(false);
    expect(isStreakAtRisk({ ...at, safe_today: false }, day(0))).toBe(true);
    expect(isStreakAtRisk({ ...at, safe_today: false }, day(1))).toBe(true);
    expect(isStreakAtRisk({ ...at, last_solve_date: day(2), safe_today: false }, day(1))).toBe(false);
  });
});

describe('days with nothing assigned', () => {
  /** Assigned on one day and solved on another, or still open. */
  const task = (assigned: number, solved: number | null, created = assigned) => ({
    status: solved === null ? ('Pending' as const) : ('Completed' as const),
    assigned_date: day(assigned), created_at: noon(created), completed_at: solved === null ? null : noon(solved),
  });

  it('keep the streak without using a freeze, however many there are', () => {
    const s = computeFromTasks([task(0, 0), task(1, 1), task(20, 20)], day(20));
    expect(s).toMatchObject({ current: 3, freezes: 1 });
    expect(Object.values(s.keptDays)).toEqual(Array(18).fill('nothing_assigned'));
  });

  it('do not include days on which a task was open, even if it was solved later', () => {
    // Open on days 1 and 2: the first takes the freeze, the second ends the streak
    expect(computeFromTasks([task(0, 0), task(1, 3)], day(3))).toMatchObject({ current: 1, freezes: 0, keptDays: { [day(1)]: 'freeze' } });
    expect(computeFromTasks([task(0, 0), task(0, null)], day(3)).current).toBe(0);
  });

  it('count a question from the day it arrived, not the day it was meant for', () => {
    expect(computeFromTasks([task(0, 0), task(1, 2, 2)], day(2))).toMatchObject({ current: 2, freezes: 1, keptDays: { [day(1)]: 'nothing_assigned' } });
  });

  it('make today safe, until something is assigned', () => {
    // Uses up the freeze on day 1
    const spent = [task(0, 0), task(1, 2)];
    expect(computeFromTasks(spent, day(3))).toMatchObject({ current: 2, freezes: 0, safeToday: true });
    expect(computeFromTasks([...spent, task(3, null)], day(3))).toMatchObject({ current: 2, freezes: 0, safeToday: false });
    expect(computeFromTasks([...spent, task(3, 3), task(3, null)], day(3)).safeToday).toBe(true);
  });

  it('still ended streaks before the start', () => {
    expect(computeFromTasks([task(-3, -3)], day(-1))).toMatchObject({ current: 0, safeToday: false });
  });
});

describe('the leaderboard', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());
  const now = (n: number) => vi.setSystemTime(new Date(`${day(n)}T12:00:00+05:30`));

  const done = (who: string, n: number) => ({ assigned_to: who, status: 'Completed', assigned_date: day(n), created_at: noon(n), completed_at: noon(n) });
  const open = (who: string) => ({ assigned_to: who, status: 'Pending', assigned_date: day(0), created_at: noon(0), completed_at: null });
  const stat = (user_id: string, current_streak: number, last: number) => ({ user_id, current_streak, max_streak: 9, last_solve_date: day(last) });

  function setup(tasks: any[], stats: any[]) {
    const db = createFakeSupabase({ tasks, user_stats: stats });
    const read: string[] = [];
    const from = (table: string) => {
      read.push(table);
      return db.from(table);
    };
    return { db: { from }, tables: db.tables, read };
  }
  const load = (tables: any) => tables.user_stats.map((s: any) => ({ ...s }));

  it('reads no tasks when nobody missed a day', async () => {
    now(10);
    const { db, tables, read } = setup([], [stat('today', 3, 10), stat('yesterday', 3, 9), stat('ended', 0, 2)]);
    const stats = load(tables);
    expect(await expireStreaks(db, stats)).toBe(stats);
    expect(read).toEqual([]);
  });

  it('ends a lost streak, keeps a frozen one, and checks each once a day', async () => {
    now(20);
    const { db, tables, read } = setup(
      [open('lost'), open('frozen'), done('lost', 15), done('lost', 16), done('frozen', 17), done('frozen', 18), done('fine', 20), done('idle', 12)],
      [stat('lost', 2, 16), stat('frozen', 2, 18), stat('fine', 1, 20), stat('idle', 1, 12)]
    );
    const after = await expireStreaks(db, load(tables));
    expect(after.map((s) => [s.user_id, s.current_streak, s.max_streak])).toEqual([['lost', 0, 9], ['frozen', 2, 9], ['fine', 1, 9], ['idle', 1, 9]]);
    expect(tables.user_stats[0].current_streak).toBe(0);

    read.length = 0;
    await expireStreaks(db, load(tables));
    expect(read).toEqual([]);

    now(21); // the only freeze is gone
    expect((await expireStreaks(db, load(tables)))[1].current_streak).toBe(0);
  });

  it('changes nothing when the tasks cannot be read', async () => {
    now(30);
    const fake = createFakeSupabase({ tasks: [open('a'), done('a', 25)], user_stats: [stat('a', 1, 25)] });
    fake.failNext('tasks.select');
    await expect(expireStreaks(fake, load(fake.tables))).rejects.toThrow();
    expect(fake.tables.user_stats[0].current_streak).toBe(1);
  });
});
