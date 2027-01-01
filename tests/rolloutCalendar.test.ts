import { expect, it } from 'vitest';
import { groupActiveProblems, isActiveFor, isScheduledFor, matchesQueueSearch } from '@/components/dashboard/rolloutCalendar';

const task = (over: any) => ({ assigned_to: 'a', assigned_by: 'm', platform: 'Codeforces', problem_slug_or_id: '1800A', assigned_date: '2027-01-01', status: 'Pending', ...over });
const scheduled = (over: any) => ({ id: 1, platform: 'LeetCode', problem_slug_or_id: 'two-sum', scheduled_date: '2027-01-05', target_year: null, ...over }) as any;
const years = new Map([['a', '2'], ['b', '3']]);

it('counts a question from two mentors once per student', () => {
  const [problem] = groupActiveProblems([task({}), task({ assigned_by: 'n', status: 'Completed' }), task({ assigned_to: 'b' })], years, new Set()).get('2027-01-01')!;
  expect(problem).toMatchObject({ totalAssigned: 2, completedCount: 1 });
});

it('finds what my cohort got, although students have a year', () => {
  const [mine] = groupActiveProblems([task({})], years, new Set(['a'])).get('2027-01-01')!;
  const [other] = groupActiveProblems([task({ assigned_to: 'b' })], years, new Set(['a'])).get('2027-01-01')!;
  expect([mine, other].map((p) => isActiveFor(p, 'cohort'))).toEqual([true, false]);
  expect([mine, other].map((p) => isActiveFor(p, '2'))).toEqual([true, false]);
});

it('shows a scheduled question only under its own audience', () => {
  expect(isScheduledFor(scheduled({ target_year: '2' }), '3')).toBe(false);
  expect(isScheduledFor(scheduled({ problem_slug_or_id: 'two-sum::year:all' }), '3')).toBe(true);
  expect([isScheduledFor(scheduled({}), 'cohort'), isScheduledFor(scheduled({ target_year: '2' }), 'cohort')]).toEqual([true, false]);
});

it('finds a question in the queue by the name on screen', () => {
  expect(matchesQueueSearch(scheduled({}), 'Two Sum')).toBe(true);
  expect(matchesQueueSearch(scheduled({ target_year: '2' }), 'year 2')).toBe(true);
  expect(matchesQueueSearch(scheduled({}), '01-05')).toBe(true);
  expect(matchesQueueSearch(scheduled({}), 'three')).toBe(false);
});
