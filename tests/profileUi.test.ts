import { describe, expect, it, vi } from 'vitest';
import { tierOfTitle } from '@/components/profile/contests/format';
import { editsAfterSave, isHandleEdited, mergeProfile, syncFor } from '@/components/profile/profileState';
import { SERIES, makeScale, realDelta, tierStops, withoutPlacement } from '@/components/profile/rating/scale';
import { dayAfterKey } from '@/components/profile/streak/spot';
import { tierProgress } from '@/components/profile/ui/tier';
import { cleanCodeforcesHandle } from '@/lib/handles';
import { computeRatingSeriesStats, type RatingPoint } from '@/lib/profileAnalytics';

// The real ones are in a file with JSX, which the tests cannot read
vi.mock('@/lib/ratingColors', () => {
  const tiers = (steps: [number, string][]) => (rating: number) => ({ label: steps.filter(([from]) => rating >= from).pop()![1], hex: '#808080' });
  return {
    getCFRatingTier: tiers([[0, 'Newbie'], [1200, 'Pupil'], [1400, 'Specialist'], [1600, 'Expert'], [1900, 'Candidate Master'], [2100, 'Master'], [2300, 'Intl. Master'], [2400, 'Grandmaster'], [3000, 'Legendary GM']]),
    getLCRatingTier: tiers([[0, 'Beginner'], [1400, 'Apprentice'], [1600, 'Competent'], [1800, 'Proficient'], [2000, 'Knight'], [2200, 'Expert'], [2400, 'Guardian']]),
  };
});

describe('saving the handles', () => {
  const sent = { lc: 'asha', cf: 'asha_cf', at: '', contact: '' };

  it('keeps what was typed while the save was running', () => {
    expect(editsAfterSave({ cf: 'asha_cf', contact: '98' }, sent)).toEqual({ contact: '98' });
    expect(editsAfterSave({ cf: 'asha_cf2' }, sent)).toEqual({ cf: 'asha_cf2' });
  });

  it('can be pressed for a link without a handle, which is then refused', () => {
    const edited = (text: string, saved: string | null) => isHandleEdited(text, saved, cleanCodeforcesHandle);
    expect(edited('https://codeforces.com/contest/4', null)).toBe(true);
    expect(edited('asha_cf', null)).toBe(true);
    expect(edited('https://codeforces.com/profile/asha_cf', 'asha_cf')).toBe(false);
    for (const [text, saved] of [['', null], ['none', null], ['https://codeforces.com/', 'https://codeforces.com/']] as const) expect(edited(text, saved)).toBe(false);
  });

  it('shows no result of the sync of the old handle', () => {
    const sync = { handle: 'Old', connected: true, status: 'error' };
    expect(syncFor(sync, 'new')).toBeUndefined();
    expect(syncFor(sync, 'old')).toBe(sync);
    expect(syncFor({ ...sync, connected: false }, 'old')).toBeUndefined();
    expect(syncFor(undefined, 'old')).toBeUndefined();
  });

  it('keeps what only one of the two answers has, but never of somebody else', () => {
    const now = { id: 'a', contact_number: '98', year: '1' };
    expect(mergeProfile<any>(now, { id: 'a', year: '2' })).toEqual({ id: 'a', contact_number: '98', year: '2' });
    expect(mergeProfile<any>(now, { id: 'b' })).toEqual({ id: 'b' });
  });
});

describe('ratings', () => {
  const round = (oldRating: number | null, newRating: number, day: number): RatingPoint =>
    ({ id: String(day), platform: 'Codeforces', contestName: `Round ${day}`, oldRating, newRating, delta: oldRating === null ? null : newRating - oldRating, timestampMs: day * 86_400_000, dateISO: '' }) as RatingPoint;
  const history = [round(0, 1450, 1), round(1450, 1480, 2), round(1480, 1470, 3)];

  it('do not count the first Codeforces round as a gain', () => {
    expect(history.map(realDelta)).toEqual([null, 30, -10]);
    expect(computeRatingSeriesStats(withoutPlacement(history))).toMatchObject({ bestGain: 30, bestGainContestName: 'Round 2', peakRating: 1480, count: 3 });
  });

  it('fill a tier only when the next one is reached', () => {
    expect([1199, 1200].map((rating) => tierProgress(rating, 'cf').percent)).toEqual([99, 0]);
    expect(tierProgress(1199, 'cf').toGo).toBe(1);
  });

  it('colour the line from top to bottom, also where a tier is only just in sight', () => {
    // 1200 is one pixel above the lower edge
    const scale = makeScale({ t0: 0, t1: 1, lo: 1217, hi: 1417, right: 0 }, 300, 200);
    const offsets = tierStops(scale, SERIES.cf.tiers).map((stop) => stop.offset);
    expect(offsets.length).toBeGreaterThan(4);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
  });

  it('know the long titles of Codeforces', () => {
    expect(['international master', 'International Grandmaster', 'legendary grandmaster', 'expert'].map((t) => tierOfTitle('Codeforces', t)?.label)).toEqual(['Intl. Master', 'Grandmaster', 'Legendary GM', 'Expert']);
    expect(tierOfTitle('LeetCode', 'Knight')?.label).toBe('Knight');
    expect(tierOfTitle('Codeforces', 'nobody')).toBeUndefined();
  });
});

it('moves by key from the total of a week as from its last day', () => {
  const total = { week: 3, day: 7 };
  const from = (key: string) => dayAfterKey(key, total, 0, 100);
  expect(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(from)).toEqual([27, 28, 20, 34]);
  expect(dayAfterKey('ArrowUp', { week: 3, day: 6 }, 0, 100)).toBe(26);
  expect([dayAfterKey('End', null, 7, 100), dayAfterKey('Home', null, 7, 100), dayAfterKey('a', null, 7, 100)]).toEqual([100, 7, undefined]);
});
