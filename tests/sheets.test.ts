import { describe, expect, it } from 'vitest';
import { CP31_RATINGS, getSheetProblem, parseSheetLink, sheetAudiencesClash } from '@/lib/cp31';
import { CP31_PROBLEMS } from '@/lib/cp31Data';
import { stepDateString } from '@/lib/dateUtils';
import { rollOutSheets } from '@/lib/sheets';
import { formatProblemTitle } from '@/lib/taskParser';
import { createFakeSupabase } from './fakeSupabase';

describe('CP-31 data', () => {
  it('has 31 different problems for each of the 12 ratings', () => {
    expect(CP31_RATINGS).toEqual([800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900]);
    const ids = CP31_RATINGS.flatMap((r) => CP31_PROBLEMS[r].map(([id]) => id));
    CP31_RATINGS.forEach((r) => expect(CP31_PROBLEMS[r]).toHaveLength(31));
    expect(new Set(ids).size).toBe(372);
    ids.forEach((id) => expect(id).toMatch(/^\d+[A-Z]\d?$/));
  });

  it('shows titles instead of bare ids', () => {
    expect(formatProblemTitle('1903A', 'Codeforces')).toBe('Halloumi Boxes (1903A)');
    expect(formatProblemTitle('4A', 'Codeforces')).toBe('4A');
  });
});

describe('sheet links', () => {
  it.each([
    ['https://www.tle-eliminators.com/cp-sheet', []],
    ['https://www.tle-eliminators.com/cp-sheet?rating=1200', [1200]],
    ['tle-eliminators.com/cp-sheet/1300', [1300]],
    ['https://www.tle-eliminators.com/cp-sheet#1300,1200', [1200, 1300]],
    ['CP31 1200 1300', [1200, 1300]],
    ['cp-31: 800', [800]],
    ['https://www.tle-eliminators.com/cp-sheet?rating=2500', []],
  ])('reads %s', (link, ratings) => expect(parseSheetLink(link)).toEqual({ sheet: 'CP31', ratings }));

  it.each(['https://codeforces.com/contest/1200/problem/A', 'https://evil.com/?u=nottle-eliminators.com', ''])(
    'ignores %s',
    (link) => expect(parseSheetLink(link)).toBeNull()
  );
});

describe('running the same rating twice', () => {
  it.each([
    ['1', '1', true], ['1', 'all', true], ['all', '4', true], ['all', 'all', true],
    [null, '2', true], [null, 'all', true], [null, null, true],
    ['1', '2', false], ['4', '3', false],
  ])('%s and %s clash: %s', (a, b, clash) => {
    expect(sheetAudiencesClash(a, b)).toBe(clash);
    expect(sheetAudiencesClash(b, a)).toBe(clash);
  });
});

describe('daily rollout', () => {
  const today = '2026-12-23';
  const sheet = (over = {}) => ({
    id: 1, mentor_id: 'm', sheet: 'CP31', rating: 1200, target_year: '1', start_date: today,
    next_index: 0, last_rollout_date: null, status: 'active', ...over,
  });
  const student = (id: string, over = {}) => ({ id, role: 'user', approval_status: 'approved', year: '1', ...over });
  const setup = (sheets: any[], users = [student('a'), student('b')]) =>
    createFakeSupabase({ sheet_schedules: sheets, users, tasks: [], mentorships: [{ mentor_id: 'm', mentee_id: 'a' }] });

  it('sends one question from each sheet every day until both run out', async () => {
    const db = setup([sheet(), sheet({ id: 2, rating: 1300 })]);
    for (let day = 0; day < 40; day++) {
      const date = stepDateString(today, day);
      await rollOutSheets(db, date);
      await rollOutSheets(db, date); // later visits on the same day add nothing
      const mine = db.tables.tasks.filter((t) => t.assigned_to === 'a' && t.assigned_date === date);
      expect(mine.map((t) => t.problem_slug_or_id)).toEqual(
        day < 31 ? [getSheetProblem(1200, day)!.id, getSheetProblem(1300, day)!.id] : []
      );
    }
    expect(db.tables.tasks).toHaveLength(31 * 2 * 2);
    expect(db.tables.sheet_schedules.map((s) => s.status)).toEqual(['completed', 'completed']);
  });

  it('sends a question once when many visits arrive together', async () => {
    const db = setup([sheet()]);
    await Promise.all(Array.from({ length: 10 }, () => rollOutSheets(db, today)));
    expect(db.tables.tasks).toHaveLength(2);
    expect(db.tables.sheet_schedules[0].next_index).toBe(1);
  });

  it('continues with the next question after a missed day', async () => {
    const db = setup([sheet({ next_index: 4, last_rollout_date: '2026-12-19' })]);
    await rollOutSheets(db, today);
    expect(db.tables.tasks.map((t) => t.problem_slug_or_id)).toEqual(Array(2).fill(getSheetProblem(1200, 4)!.id));
  });

  it('waits for the start date and skips paused sheets', async () => {
    const db = setup([sheet({ start_date: '2026-12-24' }), sheet({ id: 2, status: 'paused' })]);
    await rollOutSheets(db, today);
    expect(db.tables.tasks).toEqual([]);
  });

  it('reaches only approved students of the chosen year', async () => {
    const db = setup([sheet()], [
      student('a'), student('second', { year: '2' }), student('new', { approval_status: 'pending' }), student('boss', { role: 'admin' }),
    ]);
    await rollOutSheets(db, today);
    expect(db.tables.tasks.map((t) => t.assigned_to)).toEqual(['a']);
  });

  it('reaches only the mentor’s cohort when no year is chosen', async () => {
    const db = setup([sheet({ target_year: null })]);
    await rollOutSheets(db, today);
    expect(db.tables.tasks.map((t) => t.assigned_to)).toEqual(['a']);
  });

  it('keeps the question if there is nobody to send it to', async () => {
    const db = setup([sheet()], []);
    await rollOutSheets(db, today);
    expect(db.tables.sheet_schedules[0]).toMatchObject({ next_index: 0, last_rollout_date: null });
  });

  it('tries the same question again after a database error', async () => {
    const db = setup([sheet()]);
    db.failNext('tasks.insert');
    expect((await rollOutSheets(db, today)).errors).toHaveLength(1);
    expect(db.tables.sheet_schedules[0]).toMatchObject({ next_index: 0, last_rollout_date: null, status: 'active' });
    await rollOutSheets(db, today);
    expect(db.tables.tasks).toHaveLength(2);
  });
});
