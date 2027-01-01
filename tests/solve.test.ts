import { describe, expect, it } from 'vitest';
import { findHandleProblem, profileHandle } from '@/components/solve/handleCheck';
import { plainFormula, splitFormulas } from '@/components/solve/formulas';
import { readExtensionMessage } from '@/lib/bridge/messages';
import type { UserProfile } from '@/lib/types';

const from = (message: object) => ({ source: 'cf-side-editor', v: 2, ...message });
const submission = {
  platform: 'Codeforces',
  problemId: '1800A',
  submissionId: '42',
  verdict: 'WA',
  label: 'Wrong answer on test 3',
  url: 'https://codeforces.com/contest/1800/submission/42',
};
const problem = {
  platform: 'AtCoder',
  contestId: 'abc300',
  problem: 'abc300_a',
  title: 'A. N-choice question',
  url: 'https://atcoder.jp/contests/abc300/tasks/abc300_a',
  timeLimit: '2 sec',
  memoryLimit: '1024 MB',
  statementHtml: '<p>Hi</p>',
  samples: [{ input: '1\n', output: '2\n' }],
  handle: 'tourist',
};

describe('readExtensionMessage', () => {
  it('reads every kind of message', () => {
    expect(readExtensionMessage(from({ type: 'ready', version: '1.3.0' }))).toEqual({ v: 2, message: { type: 'ready', version: '1.3.0' } });
    expect(readExtensionMessage(from({ type: 'problem', problem }))?.message).toEqual({ type: 'problem', problem });
    expect(readExtensionMessage(from({ type: 'submission', submission }))?.message).toEqual({ type: 'submission', submission });
    expect(readExtensionMessage(from({ type: 'synced', completed: 2 }))?.message).toEqual({ type: 'synced', completed: 2 });
    expect(readExtensionMessage(from({ type: 'problem-error', code: 'not_found', message: 'x', url: '' }))?.message).toMatchObject({ code: 'not_found' });
  });

  it('says which version an older extension speaks', () => {
    expect(readExtensionMessage({ source: 'cf-side-editor', v: 1, type: 'ready', version: '1.3.0' })?.v).toBe(1);
  });

  it('ignores messages of others, its own and broken ones', () => {
    for (const data of [
      null,
      'hello',
      { type: 'ready', version: '1' },
      { source: 'ocd-site', v: 2, type: 'hello' },
      { source: 'cf-side-editor', type: 'ready', version: '1' },
      { source: 'cf-side-editor', v: NaN, type: 'ready', version: '1' },
      from({ type: 'ready' }),
      from({ type: 'unknown' }),
      from({ type: 'synced', completed: 'many' }),
      from({ type: 'problem', problem: { ...problem, statementHtml: undefined } }),
      from({ type: 'problem', problem: { ...problem, platform: 'LeetCode' } }),
      from({ type: 'submission', submission: { ...submission, submissionId: 42 } }),
      from({ type: 'submission', submission: null }),
    ]) {
      expect(readExtensionMessage(data)).toBeNull();
    }
  });

  it('keeps only addresses of the judges', () => {
    const urlOf = (url: unknown) => {
      const message = readExtensionMessage(from({ type: 'submission', submission: { ...submission, url } }))?.message;
      return message?.type === 'submission' ? message.submission.url : null;
    };
    expect(urlOf('https://m1.codeforces.com/x')).toBe('https://m1.codeforces.com/x');
    for (const url of ['javascript:alert(1)', 'http://codeforces.com/x', 'https://codeforces.com.evil.io/', 'https://evil.io/codeforces.com', undefined]) {
      expect(urlOf(url)).toBe('');
    }
  });

  it('treats no name as signed out, and an unknown error as a failed load', () => {
    const read = readExtensionMessage(from({ type: 'problem', problem: { ...problem, handle: '' } }))?.message;
    expect(read?.type === 'problem' && read.problem.handle).toBeNull();
    expect(readExtensionMessage(from({ type: 'problem-error', code: 'boom' }))?.message).toEqual({ type: 'problem-error', code: 'network', message: '', url: '' });
  });
});

describe('splitFormulas', () => {
  it('reads inline and display formulas of Codeforces', () => {
    expect(splitFormulas('Given $$$n$$$ and $$$$$$\\sum a_i$$$$$$ end', 'Codeforces')).toEqual([
      { kind: 'text', text: 'Given ' },
      { kind: 'formula', tex: 'n', display: false },
      { kind: 'text', text: ' and ' },
      { kind: 'formula', tex: '\\sum a_i', display: true },
      { kind: 'text', text: ' end' },
    ]);
  });

  it('does not take two inline formulas in a row for a display one', () => {
    expect(splitFormulas('$$$a$$$$$$b$$$', 'Codeforces')).toEqual([
      { kind: 'formula', tex: 'a', display: false },
      { kind: 'formula', tex: 'b', display: false },
    ]);
  });

  it('leaves money and unfinished marks alone', () => {
    for (const text of ['It costs $5 or $$6', 'broken $$$n', '']) {
      expect(splitFormulas(text, 'Codeforces').map((p) => (p.kind === 'text' ? p.text : '?')).join('')).toBe(text);
    }
  });

  it('reads the marks of newer AtCoder problems', () => {
    expect(splitFormulas('\\(N\\) then \\[x\\]', 'AtCoder')).toEqual([
      { kind: 'formula', tex: 'N', display: false },
      { kind: 'text', text: ' then ' },
      { kind: 'formula', tex: 'x', display: true },
    ]);
    expect(splitFormulas('$$$n$$$', 'AtCoder')).toEqual([{ kind: 'text', text: '$$$n$$$' }]);
  });
});

describe('plainFormula', () => {
  const show = (tex: string) => plainFormula(tex).map((p) => (p.sub ? `[${p.text}]` : p.text)).join('');

  it('writes what AtCoder puts into input formats', () => {
    expect(show('C_1')).toBe('C[1]');
    expect(show('A_{N,M}')).toBe('A[N,M]');
    expect(show('\\dots')).toBe('…');
    expect(show('\\vdots')).toBe('⋮');
    expect(show('\\rm{Query}')).toBe('Query');
    expect(show('\\mathrm{case}_i \\ldots')).toBe('case[i] …');
    expect(show('_Q')).toBe('[Q]');
  });

  it('keeps braces that are meant to be seen and commands it does not know', () => {
    expect(show('\\{a\\}')).toBe('{a}');
    expect(show('\\alpha')).toBe('\\alpha');
  });
});

describe('handles', () => {
  const profile = { cf_handle: 'https://codeforces.com/profile/Tourist', lc_handle: null } as UserProfile;

  it('compares without looking at capitals', () => {
    expect(findHandleProblem('tourist', profileHandle(profile, 'Codeforces'))).toBeNull();
    expect(findHandleProblem('jiangly', 'tourist')).toBe('different');
  });

  it('says what is missing', () => {
    expect(findHandleProblem(null, 'tourist')).toBe('signed_out');
    expect(findHandleProblem('tourist', null)).toBe('no_handle');
    expect(profileHandle(profile, 'AtCoder')).toBeUndefined();
    expect(findHandleProblem('tourist', undefined)).toBe('not_supported');
    expect(findHandleProblem('tourist', profileHandle({ ...profile, atcoder_handle: null }, 'AtCoder'))).toBe('no_handle');
  });
});
