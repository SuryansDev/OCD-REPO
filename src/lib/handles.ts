import { isAtCoderOn } from './judge';

/**
 * Coding platform handle sanitization and canonical link utilities
 */

const PLACEHOLDER_STRINGS = new Set(['', '--', 'null', 'none', 'n/a', '-', 'nil', 'undefined', 'not set']);

/** What comes right after the address of the judge where no handle is. */
const NOT_A_HANDLE = new Set([
  'profile', 'contest', 'contests', 'gym', 'gyms', 'problemset', 'problemsets', 'problem', 'problems', 'problem-list', 'submissions', 'group', 'groups',
  'ratings', 'blog', 'edu', 'api', 'calendar', 'help', 'register', 'enter', 'settings', 'top', 'catalog',
  'u', 'explore', 'discuss', 'study-plan', 'studyplan', 'accounts', 'assessment', 'interview', 'store', 'quest',
]);

/** Whether somebody gave a link in which there is no handle. `cleaned`: what one of the functions below made of it. */
export const isWrongLink = (raw: string | null | undefined, cleaned: string): boolean => !cleaned && /\.(com|jp)/i.test(raw || '');

/**
 * Clean and extract a Codeforces username from raw inputs
 * (handles full URLs, trailing slashes, query params, @ handles, and placeholders)
 */
export function cleanCodeforcesHandle(raw?: string | null): string {
  if (!raw) return '';
  let s = raw.trim();
  if (PLACEHOLDER_STRINGS.has(s.toLowerCase())) return '';

  // Extract from URL if student pasted a full profile link
  if (s.toLowerCase().includes('codeforces.com')) {
    const match = s.match(/codeforces\.com\/(?:profile|submissions)\/([a-zA-Z0-9_\-\.]+)/i);
    if (match) return match[1];
    // Fallback if URL is codeforces.com/tourist
    const altMatch = s.match(/codeforces\.com\/([a-zA-Z0-9_\-\.]+)/i);
    // A link to something else is not a handle
    return altMatch && !NOT_A_HANDLE.has(altMatch[1].toLowerCase()) ? altMatch[1] : '';
  }

  // Strip leading @, slashes, or trailing punctuation
  s = s.replace(/^[@\/\\]+/, '').replace(/[\/\\]+$/, '');
  if (PLACEHOLDER_STRINGS.has(s.toLowerCase())) return '';
  return s;
}

/**
 * Clean and extract a LeetCode username from raw inputs
 * (handles full URLs, /u/ paths, typos like leetcpde.com, @ handles, and placeholders)
 */
export function cleanLeetCodeHandle(raw?: string | null): string {
  if (!raw) return '';
  let s = raw.trim();
  if (PLACEHOLDER_STRINGS.has(s.toLowerCase())) return '';

  // Extract from URL (handles leetcode.com/u/user or leetcode.com/user, including common typos)
  if (s.toLowerCase().includes('leetcode.com') || s.toLowerCase().includes('leetcpde.com')) {
    const profile = s.match(/(?:leetcode|leetcpde)\.com\/u\/([a-zA-Z0-9_\-\.]+)/i);
    if (profile) return profile[1];
    const match = s.match(/(?:leetcode|leetcpde)\.com\/([a-zA-Z0-9_\-\.]+)/i);
    return match && !NOT_A_HANDLE.has(match[1].toLowerCase()) ? match[1] : '';
  }

  // Strip leading @, slashes, or trailing punctuation
  s = s.replace(/^[@\/\\]+/, '').replace(/[\/\\]+$/, '');
  if (PLACEHOLDER_STRINGS.has(s.toLowerCase())) return '';
  return s;
}

/**
 * Clean and extract an AtCoder username from raw inputs
 * (handles full URLs, @ handles, and placeholders)
 */
export function cleanAtCoderHandle(raw?: string | null): string {
  if (!raw) return '';
  let s = raw.trim();
  if (PLACEHOLDER_STRINGS.has(s.toLowerCase())) return '';

  const match = s.match(/atcoder\.jp\/users\/([a-zA-Z0-9_\-]+)/i);
  if (match) return match[1];
  if (s.toLowerCase().includes('atcoder.jp')) return '';

  // Strip leading @, slashes, or trailing punctuation
  s = s.replace(/^[@\/\\]+/, '').replace(/[\/\\]+$/, '');
  if (PLACEHOLDER_STRINGS.has(s.toLowerCase())) return '';
  return s;
}

/**
 * Returns canonical Codeforces profile URL or null if handle is missing
 */
export function getCodeforcesProfileUrl(raw?: string | null): string | null {
  const handle = cleanCodeforcesHandle(raw);
  return handle ? `https://codeforces.com/profile/${encodeURIComponent(handle)}` : null;
}

/**
 * Returns canonical LeetCode profile URL or null if handle is missing
 */
export function getLeetCodeProfileUrl(raw?: string | null): string | null {
  const handle = cleanLeetCodeHandle(raw);
  return handle ? `https://leetcode.com/u/${encodeURIComponent(handle)}/` : null;
}

/**
 * Returns canonical AtCoder profile URL, or null if handle is missing or AtCoder is not offered
 */
export function getAtCoderProfileUrl(raw?: string | null): string | null {
  const handle = cleanAtCoderHandle(raw);
  return handle && isAtCoderOn() ? `https://atcoder.jp/users/${encodeURIComponent(handle)}` : null;
}
