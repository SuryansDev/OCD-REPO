import type { MentorOption } from '@/lib/types';

export interface MentorRatings {
  cf: number;
  lc: number;
}

export type MentorSort = 'rating' | 'free';

/** People who take no new mentees stay findable, at the end. */
export function findMentors(mentors: MentorOption[], ratings: Map<string, MentorRatings>, search: string, sort: MentorSort): MentorOption[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const rating = (m: MentorOption) => ratings.get(m.id);
  const byRating = (a: MentorOption, b: MentorOption) =>
    (rating(b)?.cf || 0) - (rating(a)?.cf || 0) || (rating(b)?.lc || 0) - (rating(a)?.lc || 0);

  return mentors
    .filter((m) => words.every((word) => m.full_name.toLowerCase().includes(word)))
    .sort(
      (a, b) =>
        Number(b.accepting) - Number(a.accepting) ||
        (sort === 'free' ? a.mentee_count - b.mentee_count : 0) ||
        byRating(a, b) ||
        a.full_name.localeCompare(b.full_name)
    );
}
