import Link from 'next/link';
import { ChevronRight, Lock } from 'lucide-react';
import CountUp from '@/components/motion/CountUp';
import type { MentorshipMemberSummary, MentorshipSummary } from '@/lib/profileAnalytics';

const AVATAR = {
  mentor: 'bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300',
  mentee: 'bg-brand-100 text-brand-900 dark:bg-brand-500/20 dark:text-brand-200',
};

interface PeopleProps {
  people: MentorshipMemberSummary[];
  kind: keyof typeof AVATAR;
  /** The columns, when there is room for more than one. */
  className?: string;
}

const ROW = 'flex h-full min-h-[44px] items-center gap-2.5 rounded-lg px-2 py-1 text-[13px] leading-5 sm:min-h-[34px]';

/** Each person leads to their profile, if there is one for the viewer. */
export function People({ people, kind, className = '' }: PeopleProps) {
  if (people.length === 0) return <p className="mt-2 text-[13px] leading-5 text-surface-500 dark:text-surface-400">None yet</p>;
  return (
    <ul className={`-mx-2 mt-2 grid ${className}`}>
      {people.map((person) => {
        const about = (
          <>
            <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${AVATAR[kind]}`}>
              {person.full_name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 font-medium text-surface-900 dark:text-surface-100 [overflow-wrap:anywhere]">{person.full_name}</span>
            {person.year && (
              <span className="shrink-0 text-xs tabular-nums text-surface-500 dark:text-surface-400">{person.year === 'Alumni' ? 'Alumni' : `Year ${person.year}`}</span>
            )}
          </>
        );
        return (
          <li key={person.id} className="min-w-0">
            {person.has_profile ? (
              <Link
                href={`/profile?id=${person.id}`}
                className={`group ${ROW} transition-colors hover:bg-surface-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-surface-800/70`}
              >
                {about}
                <ChevronRight aria-hidden="true" className="-ml-1 -mr-1 h-4 w-4 shrink-0 text-surface-400 transition-transform duration-200 group-hover:translate-x-0.5 dark:text-surface-500" />
              </Link>
            ) : (
              <div className={ROW}>{about}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function PeopleHeading({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="stat-label">
      {title} <span className="ml-0.5 tabular-nums text-surface-900 dark:text-surface-100">{count}</span>
    </h3>
  );
}

/** `mentor` is a first name, or null for yourself. */
export function MenteeCount({ count, mentor }: { count: number; mentor: string | null }) {
  return (
    <p className="mt-3 flex items-center gap-3">
      <span className="stat-value-lg"><CountUp value={count} /></span>
      <span className="text-xs leading-4 text-surface-500 dark:text-surface-400">
        <span className="block text-[13px] font-medium leading-5 text-surface-900 dark:text-surface-100">{count === 1 ? 'mentee' : 'mentees'} in the cohort</span>
        {count > 0 ? `Actively mentored by ${mentor ?? 'you'}` : `${mentor ? `${mentor} is` : 'You are'} not mentoring anyone yet`}
      </span>
    </p>
  );
}

/** `whose`: "you, your" or "Asha, their". */
export function WhoSeesNames({ whose, className = '' }: { whose: string; className?: string }) {
  return (
    <p className={`flex gap-2 text-xs leading-4 text-surface-500 dark:text-surface-400 ${className}`}>
      <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      Names are visible only to {whose} mentors and mentees, common mentors and admins.
    </p>
  );
}

/** It arrives together with the stats, so it is missing while they load and when they fail. */
export function MentorshipPending({ failed }: { failed: boolean }) {
  return (
    <>
      <h2 className="panel-title">Mentorship</h2>
      <p className="panel-sub mt-0.5">
        {failed ? 'This could not be loaded. Press Refresh above to try again.' : 'Shows up here once the stats have loaded.'}
      </p>
    </>
  );
}

/** The whole topic in one full-width panel, for someone else's profile. */
export function MentorshipOverview({ mentorship, firstName, canViewDetails }: { mentorship: MentorshipSummary; firstName: string; canViewDetails: boolean }) {
  const { menteesCount, mentors, mentees } = mentorship;
  return (
    <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      <div className={`flex flex-col ${canViewDetails ? 'sm:col-span-2 lg:col-span-1' : ''}`}>
        <h2 className="panel-title">Mentorship</h2>
        <MenteeCount count={menteesCount} mentor={firstName} />
        {canViewDetails && <WhoSeesNames whose={`${firstName}, their`} className="mt-4" />}
      </div>
      {canViewDetails ? (
        <>
          <div className="lg:pt-[5px]">
            <PeopleHeading title="Mentors" count={mentors.length} />
            <People people={mentors} kind="mentor" />
          </div>
          <div className="lg:pt-[5px]">
            <PeopleHeading title="Mentees" count={menteesCount} />
            <People people={mentees} kind="mentee" />
          </div>
        </>
      ) : (
        <WhoSeesNames whose={`${firstName}, their`} className="self-end lg:col-span-2" />
      )}
    </div>
  );
}
