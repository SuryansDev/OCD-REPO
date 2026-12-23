import { CP31_PROBLEMS } from './cp31Data';

export const CP31_RATINGS = Object.keys(CP31_PROBLEMS).map(Number).sort((a, b) => a - b);
export const CP31_SHEET_LENGTH = 31;

export interface Cp31Problem {
  id: string;
  title: string;
  rating: number;
  /** 1-based position inside its rating. */
  position: number;
}

const byId = new Map<string, Cp31Problem>();
for (const rating of CP31_RATINGS) {
  CP31_PROBLEMS[rating].forEach(([id, title], i) => byId.set(id, { id, title, rating, position: i + 1 }));
}

/** Looks up a Codeforces id such as "1903A" (or "1903/A") in the sheet. */
export function getCp31Problem(problemId: string): Cp31Problem | null {
  return byId.get((problemId || '').replace('/', '').toUpperCase()) || null;
}

/** The question at a 0-based position, or null once the sheet has run out. */
export function getSheetProblem(rating: number, index: number): Cp31Problem | null {
  const entry = CP31_PROBLEMS[rating]?.[index];
  return entry ? { id: entry[0], title: entry[1], rating, position: index + 1 } : null;
}

export function isCp31Rating(rating: number): boolean {
  return CP31_RATINGS.includes(rating);
}

/**
 * Whether two schedules of the same rating may not run at once. Only two
 * different years are sure to share no students. The database applies the same
 * rule (prevent_overlapping_sheets).
 */
export function sheetAudiencesClash(a: string | null, b: string | null): boolean {
  const isOneYear = (year: string | null) => year !== null && year !== 'all';
  return !(isOneYear(a) && isOneYear(b) && a !== b);
}

export interface SheetLink {
  sheet: 'CP31';
  /** Ratings named in the link. Empty when the link points at the whole sheet. */
  ratings: number[];
}

/**
 * Recognises a CP-31 link. The rating may sit anywhere in it (?rating=1200,
 * /cp-sheet/1200, #1200), and "cp31 1200 1300" typed by hand works too.
 */
export function parseSheetLink(input: string): SheetLink | null {
  const text = (input || '').trim();
  if (!text) return null;

  const isTleLink = /(^|\/\/|\.)tle-eliminators\.com(\/|$|\?|#)/i.test(text);
  const isShorthand = /^cp\s*-?\s*31\b/i.test(text);
  if (!isTleLink && !isShorthand) return null;

  const rest = isShorthand ? text.replace(/^cp\s*-?\s*31/i, '') : text;
  const found = (rest.match(/\d+/g) || []).map(Number).filter(isCp31Rating);
  return { sheet: 'CP31', ratings: Array.from(new Set(found)).sort((a, b) => a - b) };
}
