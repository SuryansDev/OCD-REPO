import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeStreakMetrics } from '@/lib/streaks';
import { solvedAt } from './fakeSupabase';

const computeStreakMetricsFromDates = (dates: string[], ...rest: any[]) => computeStreakMetrics(solvedAt(dates), ...rest);

describe('streaks', () => {
  beforeEach(() => void vi.useFakeTimers().setSystemTime(new Date('2026-12-23T12:00:00+05:30')));
  afterEach(() => void vi.useRealTimers());

  const noon = (day: string) => `${day}T12:00:00+05:30`;

  it('counts consecutive days ending today', () => {
    const r = computeStreakMetricsFromDates(['2026-12-21', '2026-12-22', '2026-12-23'].map(noon));
    expect(r).toEqual({ current_streak: 3, max_streak: 3, last_solve_date: '2026-12-23' });
  });

  it('stays alive through the day after the last solve, then ends', () => {
    expect(computeStreakMetricsFromDates(['2026-12-21', '2026-12-22'].map(noon)).current_streak).toBe(2);
    expect(computeStreakMetricsFromDates(['2026-12-20', '2026-12-21'].map(noon)).current_streak).toBe(0);
  });

  it('counts several solves in one day once', () => {
    expect(computeStreakMetricsFromDates([noon('2026-12-23'), '2026-12-23T20:00:00+05:30']).current_streak).toBe(1);
  });

  it('uses Indian time around midnight', () => {
    // 18:29 UTC is 23:59 IST; one minute later it is the next day in India.
    const r = computeStreakMetricsFromDates(['2026-12-22T18:29:00Z', '2026-12-22T18:30:00Z']);
    expect(r.current_streak).toBe(2);
  });

  it('repairs a gap when a late solve arrives with its real time', () => {
    const synced = ['2026-12-20', '2026-12-21', '2026-12-23'].map(noon);
    expect(computeStreakMetricsFromDates(synced).current_streak).toBe(1);
    expect(computeStreakMetricsFromDates([...synced, noon('2026-12-22')]).current_streak).toBe(4);
  });

  it('never lowers the best streak', () => {
    expect(computeStreakMetricsFromDates([], 12, '2026-01-01')).toEqual({
      current_streak: 0,
      max_streak: 12,
      last_solve_date: '2026-01-01',
    });
  });

  it('crosses month and year ends', () => {
    vi.setSystemTime(new Date('2027-01-01T12:00:00+05:30'));
    expect(computeStreakMetricsFromDates(['2026-12-30', '2026-12-31', '2027-01-01'].map(noon)).current_streak).toBe(3);
  });
});
