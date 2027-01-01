'use client';

import type { ReactNode } from 'react';
import { ArrowUpRight, Pencil, Plus, RefreshCw } from 'lucide-react';
import PlatformLogo from '@/components/PlatformLogo';
import {
  cleanAtCoderHandle,
  cleanCodeforcesHandle,
  cleanLeetCodeHandle,
  getAtCoderProfileUrl,
  getCodeforcesProfileUrl,
  getLeetCodeProfileUrl,
} from '@/lib/handles';
import type { ProfileAnalyticsPayload } from '@/lib/profileAnalytics';
import { getLeaderboardTier } from '@/lib/ratingColors';
import type { UserProfile } from '@/lib/types';
import HeroFigures from './hero/HeroFigures';
import RankLadder from './hero/RankLadder';
import styles from './profilePage.module.css';
import { syncFor } from './profileState';
import { getRatings } from './ui/tier';

interface HeroShellProps {
  /** The rank colour is known, so its light can come on. */
  lit?: boolean;
  /** New stats are on their way: a light runs along the top edge until they arrive. */
  busy?: boolean;
  avatar: ReactNode;
  name: ReactNode;
  details: ReactNode;
  handles: ReactNode;
  actions: ReactNode;
  ladder: ReactNode;
  figures: ReactNode;
}

/** The layout of the header. The loading page fills the same slots, so nothing moves when the profile arrives. */
export function HeroShell({ lit = false, busy = false, avatar, name, details, handles, actions, ladder, figures }: HeroShellProps) {
  return (
    <section className="panel isolate">
      <div aria-hidden="true" className={`${styles.aurora} ${lit ? '' : 'opacity-0'}`}>
        <span className={`${styles.glow} ${styles.glowCool} -top-[190px] left-[8%] w-[46%] h-[300px]`} />
        <span className={`${styles.glow} -top-[180px] left-[34%] w-[52%] h-[330px]`} />
        <span className={`${styles.glow} ${styles.glowWarm} -top-[200px] left-[66%] w-[42%] h-[320px]`} />
        <span className={styles.dots} />
        <span className={styles.edge} />
      </div>

      {busy && <span aria-hidden="true" className={styles.sweep} />}

      {/* On wide screens the right side lines up with the last two figures below it */}
      <div className="grid gap-4 p-4 sm:p-5 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-5 lg:gap-0 lg:px-0">
        <div className="fade-in grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3.5 sm:gap-x-4 min-w-0 lg:col-span-3 lg:row-span-2 lg:px-4 xl:px-5">
          <div className="sm:row-span-3">{avatar}</div>
          <div className="min-w-0 min-h-14 sm:min-h-0 flex flex-col sm:flex-row sm:flex-wrap justify-center sm:justify-start sm:items-center gap-x-2.5 gap-y-1">
            {name}
          </div>
          <div className="col-span-2 sm:col-span-1 mt-3 sm:mt-0.5 overflow-hidden text-[13px] leading-5 text-surface-600 dark:text-surface-300">
            {details}
          </div>
          <div className="col-span-2 sm:col-span-1 mt-3 sm:mt-2.5 flex flex-wrap items-center gap-2 min-h-10 sm:min-h-7">{handles}</div>
        </div>
        <div className="fade-in flex items-start gap-2 lg:col-span-2 lg:px-4 xl:px-5 lg:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>
        <div className="fade-in sm:col-span-2 lg:self-end lg:px-4 xl:px-5">{ladder}</div>
      </div>

      {figures}
    </section>
  );
}

const CHIP =
  'flex-1 sm:flex-none inline-flex items-center gap-1.5 h-10 sm:h-7 pl-2 sm:pl-1.5 pr-2.5 sm:pr-2 rounded-lg whitespace-nowrap text-[13px] sm:text-xs font-medium transition-[background-color,box-shadow,color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

const QUIET_SURFACE =
  'bg-white/80 dark:bg-white/[0.05] shadow-[0_0_0_1px_rgba(15,23,42,0.1),0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.1)] text-surface-800 dark:text-surface-100 hover:bg-surface-50 dark:hover:bg-white/[0.1] hover:shadow-[0_0_0_1px_rgba(15,23,42,0.2),0_1px_2px_rgba(15,23,42,0.05)] dark:hover:shadow-[0_0_0_1px_rgba(255,255,255,0.18)]';

interface HandleProps {
  platform: 'LeetCode' | 'Codeforces' | 'AtCoder';
  url: string | null;
  handle: string | null;
  sync?: { status: string; errorMsg?: string | null };
  /** The sync state is still on its way: keeps its place. */
  pending: boolean;
  onLink?: () => void;
}

function Handle({ platform, url, handle, sync, pending, onLink }: HandleProps) {
  const logo = (
    <span aria-hidden="true" className="flex">
      <PlatformLogo platform={platform} framed className="w-[18px] h-[18px] rounded" />
    </span>
  );
  if (!url || !handle) {
    return onLink ? (
      <button
        type="button"
        onClick={onLink}
        className={`${CHIP} border border-dashed border-surface-300 dark:border-surface-600 text-surface-600 dark:text-surface-300 hover:border-surface-400 dark:hover:border-surface-500 hover:text-surface-900 dark:hover:text-white`}
      >
        {logo}
        Link {platform}
        <Plus className="w-3.5 h-3.5 ml-auto" />
      </button>
    ) : null;
  }
  const ok = sync?.status === 'ok';
  const state = ok ? `${platform} synced` : sync?.errorMsg || 'Sync warning';
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={sync && state} className={`group ${CHIP} ${QUIET_SURFACE}`}>
      {logo}
      <span className="sr-only">{platform} </span>
      <span className="truncate max-w-[14rem]" title={handle}>{handle}</span>
      {pending && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-surface-300 dark:bg-surface-600 animate-pulse" />}
      {sync && (
        <span className={`${styles.settle} inline-flex items-center gap-1.5`}>
          <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-amber-500 dark:bg-amber-400'}`} />
          <span className={ok ? 'sr-only' : 'text-amber-800 dark:text-amber-300'}>{ok ? 'Synced' : 'Needs attention'}</span>
        </span>
      )}
      <ArrowUpRight
        aria-hidden="true"
        className="w-3.5 h-3.5 ml-auto shrink-0 text-surface-400 dark:text-surface-500 transition-transform duration-200 ease-spring group-hover:translate-x-px group-hover:-translate-y-px"
      />
    </a>
  );
}

const BADGE = 'inline-flex items-center h-5 px-2 rounded-full text-xs font-medium whitespace-nowrap';

const ROLE_BADGE: Record<string, { label: string; look: string }> = {
  admin: { label: 'Admin', look: 'bg-amber-400/20 text-amber-800 dark:text-amber-300' },
  common_mentor: { label: 'Common mentor', look: 'bg-purple-500/[0.13] text-purple-800 dark:text-purple-300' },
  user: { label: 'Member', look: 'bg-surface-900/[0.06] text-surface-700 dark:bg-white/[0.09] dark:text-surface-200' },
};

const BUTTON =
  'inline-flex items-center justify-center gap-2 h-10 sm:h-8 px-3 rounded-lg text-[13px] font-medium whitespace-nowrap active:scale-[0.97] transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-surface-900';

interface ProfileHeroProps {
  profile: UserProfile;
  analytics: ProfileAnalyticsPayload | null;
  analyticsFailed: boolean;
  isOwnProfile: boolean;
  canEdit: boolean;
  /** The viewer's "rating colors" preference tints the name. */
  colorName: boolean;
  showEdit: boolean;
  refreshing: boolean;
  refreshDisabled: boolean;
  onRefresh: () => void;
  onEdit: () => void;
}

export default function ProfileHero({
  profile,
  analytics,
  analyticsFailed,
  isOwnProfile,
  canEdit,
  colorName,
  showEdit,
  refreshing,
  refreshDisabled,
  onRefresh,
  onEdit,
}: ProfileHeroProps) {
  const { cfRating, lcRating } = getRatings(analytics);
  const tier = getLeaderboardTier('streak', { cf_rating: cfRating, lc_rating: lcRating });
  const state = analytics ? 'ready' : analyticsFailed ? 'failed' : 'loading';
  const loading = state === 'loading';
  const tinted = colorName && tier.platform !== 'none';
  const name = profile.full_name || '';
  const role = ROLE_BADGE[profile.role] || { ...ROLE_BADGE.user, label: profile.role };
  const { approval_status: approval } = profile;

  return (
    <HeroShell
      lit={!loading}
      busy={refreshing}
      avatar={
        <span aria-hidden="true" className={`${styles.tile} w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-[28px] font-semibold text-white`}>
          {name.charAt(0).toUpperCase() || '?'}
        </span>
      }
      name={
        <>
          <h1 className="text-2xl leading-7 font-semibold tracking-[-0.022em] text-surface-900 dark:text-white [overflow-wrap:anywhere]">
            {tinted && tier.isLegendaryGM && name.charAt(0)}
            <span style={tinted ? { color: 'var(--accent)' } : undefined}>{tinted && tier.isLegendaryGM ? name.slice(1) : name}</span>
          </h1>
          <span className="flex flex-wrap items-center gap-1.5">
            {isOwnProfile && <span className={`${BADGE} bg-surface-900 text-white dark:bg-white dark:text-surface-900`}>You</span>}
            <span className={`${BADGE} ${role.look}`}>{role.label}</span>
            {approval && approval !== 'approved' && (
              <span
                className={`${BADGE} capitalize ${
                  approval === 'pending' ? 'bg-amber-400/20 text-amber-800 dark:text-amber-300' : 'bg-red-500/[0.13] text-red-800 dark:text-red-300'
                }`}
              >
                {approval}
              </span>
            )}
          </span>
        </>
      }
      details={
        <p className={styles.details}>
          {profile.email && <span className="w-full sm:w-auto [overflow-wrap:anywhere]">{profile.email}</span>}
          {profile.year && <span>{profile.year === 'Alumni' ? 'Alumni' : `Year ${profile.year}`}</span>}
          {profile.branch && <span>{profile.branch}</span>}
          {profile.roll_number && <span className="font-mono text-xs leading-5">{profile.roll_number}</span>}
        </p>
      }
      handles={
        <>
          <Handle
            platform="LeetCode"
            url={getLeetCodeProfileUrl(profile.lc_handle)}
            handle={cleanLeetCodeHandle(profile.lc_handle)}
            sync={syncFor(analytics?.leetcode, cleanLeetCodeHandle(profile.lc_handle))}
            pending={loading}
            onLink={canEdit ? onEdit : undefined}
          />
          <Handle
            platform="Codeforces"
            url={getCodeforcesProfileUrl(profile.cf_handle)}
            handle={cleanCodeforcesHandle(profile.cf_handle)}
            sync={syncFor(analytics?.codeforces, cleanCodeforcesHandle(profile.cf_handle))}
            pending={loading}
            onLink={canEdit ? onEdit : undefined}
          />
          {/* Optional and without stats to sync: shown only when there is one */}
          <Handle platform="AtCoder" url={getAtCoderProfileUrl(profile.atcoder_handle)} handle={cleanAtCoderHandle(profile.atcoder_handle)} pending={false} />
        </>
      }
      actions={
        <>
          <button type="button" onClick={onRefresh} disabled={refreshDisabled} className={`${BUTTON} ${QUIET_SURFACE} disabled:opacity-60 disabled:cursor-not-allowed`}>
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          {showEdit && (
            <button
              type="button"
              onClick={onEdit}
              className={`${BUTTON} bg-surface-900 text-white hover:bg-surface-700 dark:bg-white dark:text-surface-900 dark:hover:bg-surface-200`}
            >
              <Pencil className="w-4 h-4" strokeWidth={1.75} />
              {isOwnProfile ? 'Edit info' : 'Edit handles'}
            </button>
          )}
        </>
      }
      ladder={<RankLadder tier={tier} state={state} />}
      figures={<HeroFigures analytics={analytics} state={state} />}
    />
  );
}
