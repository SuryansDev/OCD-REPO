import { getLeaderboardTier } from '@/lib/ratingColors';
import HeroFigures from './hero/HeroFigures';
import RankLadder from './hero/RankLadder';
import { HeroShell } from './ProfileHero';

const Bar = ({ className }: { className: string }) => <span className={`block skeleton !rounded-md ${className}`} />;

const HAIRLINE = 'border-[color:var(--hairline)]';

/** Title and, on the right, the filters of a card. */
const CardHead = ({ filters }: { filters?: boolean }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="space-y-2 py-1">
      <Bar className="w-32 h-4" />
      <Bar className="w-44 h-3" />
    </div>
    {filters && <Bar className="w-56 h-8" />}
  </div>
);

/** A wide card: a row of numbers over a chart. The minimum heights are those of the real cards. */
const ChartCard = ({ className }: { className: string }) => (
  <div className={`panel p-4 sm:p-5 lg:col-span-8 flex flex-col ${className}`}>
    <CardHead filters />
    <div className={`mt-4 pb-4 flex items-end justify-between gap-6 border-b ${HAIRLINE}`}>
      <Bar className="w-36 h-7" />
      <div className="hidden sm:flex gap-7">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <Bar className="w-12 h-2.5" />
            <Bar className="w-10 h-3.5" />
          </div>
        ))}
      </div>
    </div>
    <div className="skeleton mt-4 flex-1" />
  </div>
);

const ListCard = ({ rows, className }: { rows: number; className: string }) => (
  <div className={`panel p-4 sm:p-5 lg:col-span-4 flex flex-col ${className}`}>
    <CardHead />
    <div className="mt-3 flex-1 flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`flex-1 max-h-[4.5rem] flex items-center gap-3 border-t ${HAIRLINE}`}>
          <Bar className="w-6 h-6 shrink-0" />
          <div className="flex-1 space-y-2">
            <Bar className="w-3/4 h-3" />
            <Bar className="w-1/2 h-2.5" />
          </div>
          <Bar className="w-9 h-3.5" />
        </div>
      ))}
    </div>
  </div>
);

/** Stands in for the overview while the coding stats load. */
export function PanelsSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 [&>*]:min-w-0" aria-hidden="true">
      <ChartCard className="min-h-[637px] lg:min-h-[569px]" />
      <ListCard rows={6} className="min-h-[460px]" />
      <ChartCard className="min-h-[629px] lg:min-h-[460px] xl:min-h-[474px]" />
      <ListCard rows={4} className="min-h-[421px]" />
    </div>
  );
}

/** Everything under the navbar before we know whose profile it is. Same shapes as the real page. */
export default function ProfileSkeleton() {
  return (
    <main className="page-in max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-4" aria-busy="true">
      <div className="flex items-center h-8">
        <span className="sr-only" role="status">Loading profile</span>
        <Bar className="w-36 h-3" />
      </div>
      <HeroShell
        avatar={<span className="block skeleton !rounded-2xl w-14 h-14 sm:w-16 sm:h-16" />}
        name={
          <>
            <span className="flex items-center h-7"><Bar className="w-40 h-5" /></span>
            <span className="flex items-center h-5"><Bar className="w-24 h-4" /></span>
          </>
        }
        details={
          <>
            <span className="flex items-center h-5"><Bar className="w-72 max-w-full h-3" /></span>
            <span className="flex sm:hidden items-center h-5"><Bar className="w-40 h-3" /></span>
          </>
        }
        handles={
          <>
            <Bar className="flex-1 sm:flex-none sm:w-[118px] h-10 sm:h-7" />
            <Bar className="flex-1 sm:flex-none sm:w-[118px] h-10 sm:h-7" />
          </>
        }
        actions={
          <>
            <Bar className="sm:w-24 h-10 sm:h-8" />
            <Bar className="sm:w-[98px] h-10 sm:h-8" />
          </>
        }
        ladder={<RankLadder tier={getLeaderboardTier('streak', {})} state="loading" />}
        figures={<HeroFigures analytics={null} state="loading" />}
      />
      <div className="flex items-center gap-6 h-10 overflow-hidden shadow-[inset_0_-1px_0_var(--hairline)]">
        {['w-[83px]', 'w-[102px]', 'w-[180px]', 'w-[105px]', 'w-[99px]'].map((width, i) => (
          <Bar key={i} className={`shrink-0 h-3.5 ${width}`} />
        ))}
      </div>
      <PanelsSkeleton />
    </main>
  );
}
