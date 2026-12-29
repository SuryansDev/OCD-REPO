'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import SegmentedControl from '@/components/motion/SegmentedControl';
import type { MentorOption } from '@/lib/types';
import { Loader2, Search, X } from 'lucide-react';
import { findMentors, type MentorRatings, type MentorSort } from './mentors';

const SHOWN = 30;

const SORTS = [
  { key: 'rating', label: 'Rating', ariaLabel: 'Highest Codeforces rating first' },
  { key: 'free', label: 'Fewest mentees', ariaLabel: 'Fewest mentees first' },
] as const;

function describe(mentor: MentorOption, ratings?: MentorRatings): string {
  return [
    mentor.year === 'Alumni' ? 'Alumni' : `Year ${mentor.year}`,
    `${mentor.mentee_count} ${mentor.mentee_count === 1 ? 'mentee' : 'mentees'}`,
    ratings?.cf && `CF ${ratings.cf}`,
    ratings?.lc && `LC ${Math.round(ratings.lc)}`,
  ].filter(Boolean).join(' • ');
}

export default function MentorPicker({ mentors, ratings, onRequest }: {
  mentors: MentorOption[];
  /** By user id. Arrives with the leaderboard, after the names. */
  ratings: Map<string, MentorRatings>;
  onRequest: (mentorId: string) => Promise<boolean>;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<MentorSort>('rating');
  const [requestingId, setRequestingId] = useState<string | null>(null);

  const found = useMemo(() => findMentors(mentors, ratings, search, sort), [mentors, ratings, search, sort]);

  const request = async (id: string) => {
    setRequestingId(id);
    await onRequest(id);
    setRequestingId(null);
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-surface-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search mentors by name"
            placeholder="Search by name…"
            className="input-field pl-9 pr-8 py-1.5 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear mentor search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-700 dark:hover:text-surface-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <SegmentedControl
          ariaLabel="Sort mentors"
          size="sm"
          className="self-start sm:self-auto shrink-0"
          activeClassName="text-brand-600 dark:text-white"
          items={SORTS}
          value={sort}
          onChange={setSort}
        />
      </div>

      {found.length === 0 ? (
        <p className="p-6 text-center text-xs text-surface-500 dark:text-surface-400 border border-dashed border-surface-200 dark:border-surface-800 rounded-xl">
          {search ? 'Nobody with that name can be requested.' : 'There is nobody left to request.'}
        </p>
      ) : (
        <ul aria-label="Mentors" className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {found.slice(0, SHOWN).map((mentor, i) => (
            <li
              key={mentor.id}
              style={{ '--i': Math.min(i, 8) } as CSSProperties}
              className="row-in flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-surface-50/70 dark:bg-surface-850/70 border border-surface-200 dark:border-surface-800"
            >
              <div className="min-w-0">
                <Link
                  href={`/profile?id=${mentor.id}`}
                  className="block w-fit max-w-full truncate text-sm font-bold text-surface-900 dark:text-surface-100 hover:text-brand-700 dark:hover:text-brand-300 hover:underline transition-colors"
                >
                  {mentor.full_name}
                </Link>
                <p className="text-xs text-surface-500 dark:text-surface-400 truncate mt-0.5 tabular-nums">{describe(mentor, ratings.get(mentor.id))}</p>
              </div>
              {mentor.accepting ? (
                <button
                  type="button"
                  onClick={() => request(mentor.id)}
                  disabled={requestingId !== null}
                  aria-label={`Request ${mentor.full_name} as your mentor`}
                  className="btn-secondary py-1.5 px-3 text-xs shrink-0 disabled:opacity-50"
                >
                  {requestingId === mentor.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Request
                </button>
              ) : (
                <span className="shrink-0 text-xs font-semibold text-surface-500 dark:text-surface-400">Not accepting</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {found.length > SHOWN && (
        <p className="text-xs text-surface-500 dark:text-surface-400 mt-2">Showing {SHOWN} of {found.length}. Search to find the others.</p>
      )}
    </div>
  );
}
