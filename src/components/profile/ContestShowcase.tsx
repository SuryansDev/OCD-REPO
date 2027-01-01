'use client';

import { useMemo, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays } from 'lucide-react';
import CountUp from '@/components/motion/CountUp';
import InView from '@/components/motion/InView';
import PlatformLogo from '@/components/PlatformLogo';
import {
  computeRatingSeriesStats,
  formatShortDateLabel,
  mergeContestHistory,
  type CodeforcesAnalytics,
  type LeetCodeAnalytics,
  type RatingPoint,
} from '@/lib/profileAnalytics';
import ContestLog from './contests/ContestLog';
import { deltaColor, rankText, solvedText } from './contests/format';
import LatestContestCard from './contests/LatestContestCard';
import styles from './contests/contests.module.css';
import { SERIES, realDelta, signed, tierColor, withoutPlacement } from './rating/scale';
import PanelHeader from './ui/PanelHeader';
import Stat from './ui/Stat';

const TREND_ROUNDS = 12;

interface ContestShowcaseProps {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
}

function formatFinishTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '—';
  const mins = Math.floor(seconds / 60);
  const hrs = Math.floor(mins / 60);
  return hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`;
}

/** Codeforces reports 0 for the rating before the first round. */
function ratingBefore(contest: RatingPoint | null): string {
  if (contest?.oldRating === 0) return 'Unrated';
  return contest?.oldRating?.toString() ?? '—';
}

const bestRankNote = (rank: number | null, short: string) => (rank ? `Best rank #${rank.toLocaleString()}` : `No ${short} rank yet`);

function PeakLabel({ platform }: { platform: RatingPoint['platform'] }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <PlatformLogo platform={platform} framed className="w-4 h-4 rounded p-px md:hidden lg:inline-flex" />
      {platform} peak
    </span>
  );
}

export default function ContestShowcase({ codeforces, leetcode }: ContestShowcaseProps) {
  const allContests = useMemo(
    () => mergeContestHistory(codeforces.ratingHistory, leetcode.ratingHistory),
    [codeforces.ratingHistory, leetcode.ratingHistory]
  );

  const summary = useMemo(() => {
    const cf = computeRatingSeriesStats(withoutPlacement(codeforces.ratingHistory));
    const lc = computeRatingSeriesStats(leetcode.ratingHistory);
    const deltas = allContests.map(realDelta).filter((delta) => delta !== null);
    const positive = deltas.filter((delta) => delta >= 0).length;
    const topGain = [
      { platform: 'CF', delta: cf.bestGain, contest: cf.bestGainContestName },
      { platform: 'LC', delta: lc.bestGain, contest: lc.bestGainContestName },
    ].reduce((best, next) => ((next.delta ?? -Infinity) > (best.delta ?? -Infinity) ? next : best));

    return {
      positive,
      rated: deltas.length,
      positiveRate: deltas.length > 0 ? Math.round((positive / deltas.length) * 100) : null,
      topGain,
      cfBestRank: cf.bestRank,
      cfPeak: codeforces.maxRating ?? cf.peakRating,
      lcBestRank: lc.bestRank,
      lcPeak: leetcode.maxContestRating ?? lc.peakRating,
    };
  }, [allContests, codeforces, leetcode]);

  const trends = useMemo(() => {
    const of = (platform: RatingPoint['platform']) =>
      allContests
        .filter((c) => c.platform === platform)
        .slice(0, TREND_ROUNDS)
        .map((c) => c.newRating)
        .reverse();
    return { cf: of('Codeforces'), lc: of('LeetCode') };
  }, [allContests]);

  const count = (value: number | null, color?: string, format?: (n: number) => string) =>
    value === null ? (
      '—'
    ) : (
      <span style={{ color }}>
        <CountUp value={value} format={format} />
      </span>
    );
  const { cfPeak, lcPeak, topGain } = summary;

  const milestones = [
    {
      label: 'Total rated rounds',
      value: count(allContests.length),
      note: `CF ${codeforces.ratingHistory.length} · LC ${leetcode.ratingHistory.length}`,
    },
    {
      label: 'Positive rating rate',
      value: count(summary.positiveRate, undefined, (n) => `${n}%`),
      note: summary.rated > 0 ? `${summary.positive}/${summary.rated} non-negative` : 'No rating deltas yet',
    },
    {
      label: <PeakLabel platform="Codeforces" />,
      value: count(cfPeak, tierColor(SERIES.cf.tierOf(cfPeak))),
      note: bestRankNote(summary.cfBestRank, 'CF'),
    },
    {
      label: <PeakLabel platform="LeetCode" />,
      value: count(lcPeak, tierColor(SERIES.lc.tierOf(lcPeak))),
      note: bestRankNote(summary.lcBestRank, 'LC'),
    },
    {
      label: topGain.delta === null ? 'Top surge' : `Top surge (${topGain.platform})`,
      value: count(topGain.delta, deltaColor(topGain.delta ?? 0), signed),
      note: topGain.contest ? (
        <span title={topGain.contest} className="line-clamp-2">
          {topGain.contest}
        </span>
      ) : (
        'No rating deltas yet'
      ),
    },
  ];

  const { latestContest: cfLatest } = codeforces;
  const { latestContest: lcLatest } = leetcode;

  return (
    <div className="space-y-4">
      <InView as="section" className="panel p-4 sm:p-5">
        <PanelHeader
          title={<>Contest performance &amp; history</>}
          sub="Latest contest standings, global percentiles, and round-by-round rating deltas"
        >
          <Link
            href="/contests"
            className="group inline-flex h-10 sm:h-8 items-center gap-2 px-3 rounded-lg border border-surface-200 dark:border-surface-700/70 whitespace-nowrap text-[13px] font-medium text-surface-700 dark:text-surface-200 hover:border-surface-300 dark:hover:border-surface-600 hover:bg-surface-50 dark:hover:bg-surface-850 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <CalendarDays className="w-4 h-4 text-brand-600 dark:text-brand-300" strokeWidth={1.75} />
            Upcoming contest calendar
            <ArrowRight className="w-3.5 h-3.5 text-surface-400 transition-transform duration-300 ease-spring group-hover:translate-x-0.5" />
          </Link>
        </PanelHeader>

        <dl className={`mt-4 ${styles.milestones}`}>
          {milestones.map((milestone, i) => (
            <Stat key={i} {...milestone} className="rise" style={{ '--i': i } as CSSProperties} />
          ))}
        </dl>
      </InView>

      <InView className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-y-0">
        <LatestContestCard
          index={0}
          platform="Codeforces"
          title="Latest Codeforces round"
          subtitle={
            codeforces.contestsCount > 0
              ? `${codeforces.contestsCount} rated round${codeforces.contestsCount === 1 ? '' : 's'} · Best #${codeforces.bestRank?.toLocaleString() || '—'}`
              : codeforces.handle
                ? `@${codeforces.handle}`
                : 'Handle not configured'
          }
          badge={codeforces.rankTitle}
          contest={cfLatest}
          trend={trends.cf}
          facts={
            cfLatest
              ? [
                  { label: 'Rank', value: rankText(cfLatest) },
                  { label: 'Rating before', value: ratingBefore(cfLatest) },
                  { label: 'Peak rating', value: cfPeak?.toString() ?? '—' },
                  { label: 'Held on', value: formatShortDateLabel(cfLatest.dateISO) },
                ]
              : []
          }
          emptyText={
            codeforces.connected
              ? 'No rated Codeforces contests recorded yet.'
              : 'Connect a Codeforces handle to see contest performance.'
          }
        />
        <LatestContestCard
          index={1}
          platform="LeetCode"
          title="Latest LeetCode contest"
          subtitle={
            leetcode.attendedContestsCount > 0
              ? `${leetcode.attendedContestsCount} attended${
                  leetcode.contestTopPercentage !== null ? ` · Top ${leetcode.contestTopPercentage.toFixed(1)}%` : ''
                }`
              : leetcode.handle
                ? `@${leetcode.handle}`
                : 'Handle not configured'
          }
          badge={leetcode.contestBadge}
          contest={lcLatest}
          trend={trends.lc}
          facts={
            lcLatest
              ? [
                  { label: 'Rank', value: rankText(lcLatest) },
                  { label: 'Solved', value: solvedText(lcLatest) },
                  { label: 'Finish time', value: formatFinishTime(lcLatest.finishTimeSeconds) },
                  { label: 'Held on', value: formatShortDateLabel(lcLatest.dateISO) },
                ]
              : []
          }
          emptyText={
            leetcode.connected
              ? leetcode.status === 'private_or_not_found'
                ? 'LeetCode profile is private or handle was not found.'
                : 'No attended LeetCode contests recorded yet.'
              : 'Connect a LeetCode handle to see contest performance.'
          }
        />
      </InView>

      {allContests.length > 0 && <ContestLog contests={allContests} />}
    </div>
  );
}
