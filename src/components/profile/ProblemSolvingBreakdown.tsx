'use client';

import type { ReactNode } from 'react';
import type { CodeforcesAnalytics, LeetCodeAnalytics } from '@/lib/profileAnalytics';
import CountUp from '@/components/motion/CountUp';
import InView from '@/components/motion/InView';
import PlatformLogo from '@/components/PlatformLogo';
import RankedTopics from './skills/RankedTopics';
import RatingHistogram from './skills/RatingHistogram';
import SolvedGrid from './skills/SolvedGrid';
import { AlertCircle, Link2 } from 'lucide-react';

interface ProblemSolvingBreakdownProps {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
}

const withCommas = (value: number) => value.toLocaleString();

interface PlatformPanelProps {
  platform: 'LeetCode' | 'Codeforces';
  details: string[];
  total: number;
  children: ReactNode;
}

/** The two panels share their rows (subgrid), so charts and topic lists start at the same height. */
function PlatformPanel({ platform, details, total, children }: PlatformPanelProps) {
  return (
    <InView
      as="section"
      className="panel p-4 sm:p-5 flex flex-col gap-5 lg:grid lg:row-span-3 lg:grid-rows-subgrid"
    >
      <header className="flex items-center sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <PlatformLogo platform={platform} framed className="w-9 h-9 p-1 rounded-lg shrink-0" />
          <div className="min-w-0">
            <h2 className="panel-title">{platform}</h2>
            <p className="panel-sub flex flex-wrap gap-x-2.5">
              {details.map((detail) => (
                <span key={detail} className="break-all">{detail}</span>
              ))}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="stat-value-lg leading-7"><CountUp value={total} format={withCommas} /></p>
          <p className="stat-note">problems solved</p>
        </div>
      </header>
      {children}
    </InView>
  );
}

/** Takes the place of the chart and the topics. */
function Message({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="lg:row-span-2 flex flex-col items-center justify-center gap-3 py-8 text-center">
      {icon}
      <p className="max-w-xs text-[13px] leading-5 text-surface-600 dark:text-surface-300">{children}</p>
    </div>
  );
}

const TOPICS = 'pt-4 border-t border-surface-200/80 dark:border-surface-800';

export default function ProblemSolvingBreakdown({ codeforces, leetcode }: ProblemSolvingBreakdownProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-y-5">
      <PlatformPanel
        platform="LeetCode"
        total={leetcode.totalSolved || 0}
        details={[
          leetcode.handle ? `@${leetcode.handle}` : 'Handle not set',
          ...(leetcode.globalProfileRanking ? [`Global rank #${leetcode.globalProfileRanking.toLocaleString()}`] : []),
        ]}
      >
        {leetcode.status === 'private_or_not_found' ? (
          <Message icon={<AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />}>
            {leetcode.errorMsg || 'LeetCode profile is private or could not be found.'}
          </Message>
        ) : !leetcode.connected && !leetcode.totalSolved ? (
          <Message icon={<Link2 className="w-5 h-5 text-surface-400" />}>
            Connect a LeetCode handle to inspect solved problems by difficulty and topic.
          </Message>
        ) : (
          <>
            <SolvedGrid
              easy={leetcode.easySolved || 0}
              medium={leetcode.mediumSolved || 0}
              hard={leetcode.hardSolved || 0}
              total={leetcode.totalSolved || 0}
            />
            {leetcode.topTags.length > 0 && (
              <div className={TOPICS}>
                <RankedTopics title="Top topics" topics={leetcode.topTags} barClassName="bg-amber-500" />
              </div>
            )}
          </>
        )}
      </PlatformPanel>

      <PlatformPanel
        platform="Codeforces"
        total={codeforces.totalSolved || 0}
        details={[
          codeforces.handle ? `@${codeforces.handle}` : 'Handle not set',
          ...(codeforces.maxRating ? [`Max rating ${codeforces.maxRating}`] : []),
        ]}
      >
        {codeforces.status === 'private_or_not_found' ? (
          <Message icon={<AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />}>
            {codeforces.errorMsg || 'Codeforces handle not found.'}
          </Message>
        ) : codeforces.ratingDistribution.length > 0 ? (
          <>
            <RatingHistogram buckets={codeforces.ratingDistribution} />
            {(codeforces.topTags.length > 0 || codeforces.recentSubmissionsTruncated) && (
              <div className={TOPICS}>
                {codeforces.topTags.length > 0 && (
                  <RankedTopics title="Top problem tags" topics={codeforces.topTags} barClassName="bg-blue-500" />
                )}
                {codeforces.recentSubmissionsTruncated && (
                  <p className="stat-note mt-3">
                    Rating breakdown and tags reflect the latest {codeforces.analyzedSubmissionCount?.toLocaleString()} Codeforces submissions.
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <Message icon={<Link2 className="w-5 h-5 text-surface-400" />}>
            {codeforces.connected
              ? 'No Codeforces problem submissions found yet.'
              : 'Connect a Codeforces handle to inspect difficulty distribution and tags.'}
          </Message>
        )}
      </PlatformPanel>
    </div>
  );
}
