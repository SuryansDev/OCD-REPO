import type { CSSProperties } from 'react';
import { ArrowDown, ArrowUp, Award, ExternalLink } from 'lucide-react';
import CountUp from '@/components/motion/CountUp';
import PlatformLogo from '@/components/PlatformLogo';
import type { RatingPoint } from '@/lib/profileAnalytics';
import { SERIES, signed, tierColor } from '../rating/scale';
import Sparkline from '../ui/Sparkline';
import { tierProgress } from '../ui/tier';
import { deltaColor, SERIES_COLOR } from './format';
import styles from './contests.module.css';

interface LatestContestCardProps {
  platform: RatingPoint['platform'];
  title: string;
  subtitle: string;
  badge?: string | null;
  contest: RatingPoint | null;
  /** Ratings after the last rounds, oldest first. */
  trend: number[];
  facts: Array<{ label: string; value: string }>;
  emptyText: string;
  index: number;
}

const CHIP = 'inline-flex items-center gap-1 rounded-full text-xs font-semibold';

function Change({ delta }: { delta: number | null }) {
  if (!delta) {
    return (
      <span className={`${CHIP} px-2 py-0.5 tabular-nums whitespace-nowrap bg-surface-500/10 text-surface-600 dark:text-surface-300`}>
        {delta === null ? 'Change —' : signed(delta)}
      </span>
    );
  }
  const Icon = delta < 0 ? ArrowDown : ArrowUp;
  const color =
    delta < 0
      ? 'bg-rose-500/10 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
      : 'bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  return (
    <span className={`${CHIP} pop-in pl-1.5 pr-2 py-0.5 tabular-nums ${color}`} style={{ '--delay': '500ms' } as CSSProperties}>
      <Icon aria-hidden="true" className="w-3 h-3" strokeWidth={2.5} />
      {signed(delta)}
    </span>
  );
}

function Badge({ platform, title }: { platform: RatingPoint['platform']; title: string }) {
  const { tiers } = SERIES[platform === 'Codeforces' ? 'cf' : 'lc'];
  const match = tiers.find(({ tier }) => tier.label.toLowerCase() === title.toLowerCase());
  const color = match && tierColor(match.tier);
  return (
    <span className={`${CHIP} shrink-0 h-6 px-2 capitalize border border-surface-200 dark:border-surface-700/70 text-surface-700 dark:text-surface-200`}>
      {platform === 'LeetCode' ? (
        <Award aria-hidden="true" className="w-3.5 h-3.5 -ml-0.5" style={{ color }} />
      ) : (
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-surface-400" style={{ backgroundColor: color }} />
      )}
      {title}
    </span>
  );
}

/** Four rows (heading, name, rating, facts) that line up with the card next to it. */
export default function LatestContestCard({ platform, title, subtitle, badge, contest, trend, facts, emptyText, index }: LatestContestCardProps) {
  const progress = contest && contest.newRating > 0 ? tierProgress(contest.newRating, platform === 'Codeforces' ? 'cf' : 'lc') : null;
  const net = trend.length > 1 ? trend[trend.length - 1] - trend[0] : null;

  return (
    <article className={`panel rise p-4 sm:p-5 ${styles.latest}`} style={{ '--c': SERIES_COLOR[platform], '--i': index * 2 } as CSSProperties}>
      <span aria-hidden="true" className={styles.glow} />

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <PlatformLogo platform={platform} framed className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] p-[5px] ${styles.tile}`} />
          <div className="min-w-0">
            <h3 className="text-[13px] sm:text-sm leading-5 sm:leading-5 font-semibold text-surface-900 dark:text-white">{title}</h3>
            <p className="text-xs text-surface-500 dark:text-surface-400 tabular-nums">{subtitle}</p>
          </div>
        </div>
        {badge && <Badge platform={platform} title={badge} />}
      </div>

      {!contest && (
        <p className={`flex items-center justify-center py-10 text-center text-[13px] text-surface-500 dark:text-surface-400 ${styles.rest}`}>
          {emptyText}
        </p>
      )}

      {contest && (
        <>
          <p className="mt-4 text-sm font-medium text-surface-800 dark:text-surface-100 line-clamp-2">
            {contest.contestUrl ? (
              <a
                href={contest.contestUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={contest.contestName}
                className="group rounded transition-colors hover:text-brand-600 dark:hover:text-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {contest.contestName}
                <ExternalLink aria-hidden="true" className="inline w-3.5 h-3.5 ml-1.5 -mt-0.5 text-surface-400 transition-colors group-hover:text-current" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ) : (
              contest.contestName
            )}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-x-4">
            <div className={`min-w-0 ${net === null ? 'col-span-2' : ''}`}>
              <p className="stat-label">Rating</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2.5">
                <CountUp value={contest.newRating} className="stat-value-lg" />
                <Change delta={contest.delta} />
              </p>
              {progress && (
                <p className="mt-1 text-xs text-surface-500 dark:text-surface-400 tabular-nums">
                  <span className="font-semibold" style={{ color: tierColor(progress.tier) }}>
                    {progress.tier.label}
                  </span>
                  {progress.next && `, ${progress.toGo} to ${progress.next.label}`}
                </p>
              )}
            </div>
            {net !== null && (
              <div className="min-w-0 flex flex-col">
                <p className="stat-label flex justify-between gap-2 whitespace-nowrap tabular-nums">
                  Last {trend.length} rounds
                  <span style={{ color: deltaColor(net) }}>{signed(net)}</span>
                </p>
                <Sparkline values={trend} color="var(--c)" className="mt-1.5 flex-1 min-h-[48px] w-full" />
              </div>
            )}
          </div>

          <dl className="mt-4 pt-3 self-end grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2.5 border-t border-surface-200/80 dark:border-surface-800">
            {facts.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="stat-label">{label}</dt>
                <dd className="mt-0.5 text-sm font-medium text-surface-900 dark:text-white tabular-nums whitespace-nowrap">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </article>
  );
}
