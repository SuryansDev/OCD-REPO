import { describe, expect, it } from 'vitest';
import { formatCsesTaskTitle } from '@/lib/cses';
import { formatScheduledDateLabel } from '@/lib/dateUtils';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, isWrongLink } from '@/lib/handles';
import { getProfileTaskLink } from '@/lib/profileAnalytics';
import { getTaskLink, parseTaskLink } from '@/lib/taskParser';

const idOf = (link: string) => parseTaskLink(link)?.problemSlugOrId ?? null;

describe('links to problems', () => {
  it('reads the usual ones', () => {
    for (const [link, id] of [
      ['https://codeforces.com/contest/1800/problem/a', '1800A'],
      ['codeforces.com/problemset/problem/1800/E1?locale=en', '1800E1'],
      ['https://m1.codeforces.com/gym/104000/problem/AB', '104000AB'],
      ['https://leetcode.com/problems/Two-Sum/description/?envType=daily', 'two-sum'],
      ['https://leetcode.com/contest/weekly-contest-400/problems/two-sum/', 'two-sum'],
      ['https://cses.fi/problemset/task/1068', '1068'],
      ['https://cses.fi/problemset/view/1068/', '1068'],
      ['https://cses.fi/problemset/stats/1068/', '1068'],
      ['cses 1068', '1068'],
      ['https://atcoder.jp/contests/abc300/tasks/abc300_a', 'abc300/abc300_a'],
      ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3s', 'dQw4w9WgXcQ'],
      ['https://youtu.be/dQw4w9WgXcQ?si=x', 'dQw4w9WgXcQ'],
      ['https://youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
      ['https://m.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ]) expect(idOf(link), link).toBe(id);
  });

  it('refuses other hosts, other pages and a year hidden in a video', () => {
    for (const link of [
      'https://evil-codeforces.com/contest/1800/problem/A',
      'https://example.com/?next=https://codeforces.com/contest/1800/problem/A',
      'https://codeforces.com/profile/me?from=/contest/1800/problem/A',
      'https://notleetcode.com/problems/two-sum',
      'https://www.youtube.com/playlist?list=PL123',
      'https://www.youtube.com/@channel',
      'https://www.youtube.com/watch?v=x::year:all',
      'https://youtu.be/dQw4w9WgXcQ::year:all',
      'https://cses.fi/243/task/A',
      'https://cses.fi/problemset/result/9876543/',
    ]) expect(idOf(link), link).toBeNull();
  });

  it('opens what was saved', () => {
    const link = (platform: string, problem_slug_or_id: string) => getTaskLink({ platform, problem_slug_or_id });
    expect(link('Codeforces', '104000AB')).toBe('https://codeforces.com/gym/104000/problem/AB');
    expect(link('Codeforces', '1800/A')).toBe('https://codeforces.com/problemset/problem/1800/A');
    expect(link('YouTube', 'a&b=c')).toBe('https://www.youtube.com/watch?v=a%26b%3Dc');
    expect(getProfileTaskLink({ platform: 'Codeforces', problem_slug_or_id: '104000AB' })).toBe(link('Codeforces', '104000AB'));
  });
});

describe('titles of CSES problems', () => {
  it('have the right number', () => {
    expect(formatCsesTaskTitle('1734')).toContain('Distinct Values Queries');
    expect(formatCsesTaskTitle('1732')).toContain('Finding Borders');
    expect(formatCsesTaskTitle('1110')).toContain('Minimal Rotation');
    expect(formatCsesTaskTitle('2430')).toBe('CSES Task #2430');
  });
});

describe('handles', () => {
  it('tells a link without a handle from an empty field', () => {
    const isWrong = (raw: string) => isWrongLink(raw, cleanCodeforcesHandle(raw));
    expect(isWrong('https://codeforces.com/contest/1900')).toBe(true);
    expect(['', '--', 'tourist', 'https://codeforces.com/profile/tourist'].filter(isWrong)).toEqual([]);
  });

  it('come out of what people paste', () => {
    expect(cleanCodeforcesHandle('https://codeforces.com/profile/tourist?x=1')).toBe('tourist');
    expect(cleanCodeforcesHandle('codeforces.com/submissions/tourist')).toBe('tourist');
    expect(cleanCodeforcesHandle(' @tourist ')).toBe('tourist');
    expect(cleanLeetCodeHandle('https://leetcode.com/u/me_1/')).toBe('me_1');
    expect(cleanLeetCodeHandle('https://leetcode.com/me_1')).toBe('me_1');
    expect(cleanAtCoderHandle('https://atcoder.jp/users/me')).toBe('me');
  });

  it('are not the word after the address of a judge', () => {
    for (const link of ['https://leetcode.com/problems/two-sum/', 'https://leetcode.com/u/', 'https://leetcode.com']) expect(cleanLeetCodeHandle(link), link).toBe('');
    for (const link of ['https://codeforces.com/problemset/problem/1/A', 'https://codeforces.com/contests', 'codeforces.com']) expect(cleanCodeforcesHandle(link), link).toBe('');
    expect(cleanAtCoderHandle('https://atcoder.jp/contests/abc300')).toBe('');
  });
});

describe('the day of a scheduled question', () => {
  it('is tomorrow as seen from the given day', () => {
    expect(formatScheduledDateLabel('2024-03-01', '2024-02-29')).toContain('Tomorrow');
  });
});
