import { describe, expect, it } from 'vitest';
import { compareWeekly, computeWeeklyScores, getWeekStart, type CompletedRow } from '@/lib/weekly';

const row = (who: string, problem: string, when: string, over: Partial<CompletedRow> = {}): CompletedRow => ({
  assigned_to: who, platform: 'Codeforces', problem_slug_or_id: problem,
  completed_at: when, created_at: '2026-12-01T00:00:00Z', ...over,
});

describe('weekly leaderboard', () => {
  it('starts on Monday in India', () => {
    expect(getWeekStart('2026-12-21')).toBe('2026-12-21'); // Monday
    expect(getWeekStart('2026-12-27')).toBe('2026-12-21'); // Sunday
    expect(getWeekStart('2027-01-01')).toBe('2026-12-28');
  });

  it('resets at Monday 00:00 IST', () => {
    const scores = computeWeeklyScores(
      [row('a', '1A', '2026-12-20T18:29:59Z'), row('a', '2A', '2026-12-20T18:30:00Z'), row('a', '3A', '2026-12-27T18:30:00Z')],
      '2026-12-21'
    );
    expect(scores.get('a')!.solved).toBe(1);
  });

  it('counts different problems and active days', () => {
    const scores = computeWeeklyScores(
      [
        row('a', '1A', '2026-12-21T06:00:00Z'),
        row('a', '1A', '2026-12-22T06:00:00Z'),
        row('a', '2A', '2026-12-22T07:00:00Z'),
        row('a', 'vid', '2026-12-23T07:00:00Z', { platform: 'YouTube' }),
      ],
      '2026-12-21'
    );
    expect(scores.get('a')).toEqual({ solved: 2, days: 2, last_at: '2026-12-22T07:00:00Z' });
  });

  it('gives no points for problems solved before they were assigned', () => {
    const t = '2026-12-22T00:05:00Z';
    expect(computeWeeklyScores([row('a', '1A', t, { created_at: '2026-12-22T00:05:00+00:00' })], '2026-12-21').size).toBe(0);
  });

  it('breaks ties by active days, then by who got there first', () => {
    const s = (solved: number, days: number, last_at: string) => ({ solved, days, last_at });
    const list = [s(3, 1, '2026-12-22T00:00:00Z'), s(3, 2, '2026-12-23T00:00:00Z'), s(3, 2, '2026-12-22T00:00:00Z'), null, s(5, 1, '2026-12-23T00:00:00Z')];
    expect([...list].sort(compareWeekly)).toEqual([list[4], list[2], list[1], list[0], null]);
  });
});
