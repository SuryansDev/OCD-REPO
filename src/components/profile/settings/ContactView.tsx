import type { ReactNode } from 'react';
import { ArrowUpRight, Phone } from 'lucide-react';
import PlatformLogo from '@/components/PlatformLogo';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, getAtCoderProfileUrl, getCodeforcesProfileUrl, getLeetCodeProfileUrl } from '@/lib/handles';
import { hasAtCoderField } from '@/lib/judge';
import type { ProfileAnalyticsPayload } from '@/lib/profileAnalytics';
import type { UserProfile } from '@/lib/types';
import PanelHeader from '../ui/PanelHeader';
import LeetCodeNote from './LeetCodeNote';
import SyncStatus from './SyncStatus';

function Row({ icon, label, value, empty, status, action }: { icon: ReactNode; label: string; value: string; empty: string; status?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-[color:var(--hairline)] py-3">
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center text-surface-500 dark:text-surface-400">{icon}</span>
      <dl className="min-w-0 flex-1">
        <dt className="stat-label">{label}</dt>
        <dd className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm leading-5">
          <span className={value ? 'font-medium text-surface-900 dark:text-surface-100 [overflow-wrap:anywhere]' : 'text-surface-500 dark:text-surface-400'}>{value || empty}</span>
          {status}
        </dd>
      </dl>
      {action}
    </div>
  );
}

const actionClass =
  'inline-flex h-10 shrink-0 items-center gap-1 rounded-lg px-3 text-[13px] font-medium text-surface-800 shadow-[inset_0_0_0_1px_var(--hairline)] transition-colors hover:bg-surface-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-surface-200 dark:hover:bg-surface-800 sm:h-8 sm:px-2.5';

function ProfileLink({ href, name, handle }: { href: string | null; name: string; handle: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`View ${handle} on ${name}`} className={actionClass}>
      View
      <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 text-surface-500 dark:text-surface-400" />
    </a>
  );
}

/** Someone else's handles and number, to read and follow. */
export default function ContactView({ profile, analytics }: { profile: UserProfile; analytics: ProfileAnalyticsPayload | null }) {
  const lc = cleanLeetCodeHandle(profile.lc_handle);
  const cf = cleanCodeforcesHandle(profile.cf_handle);
  const at = cleanAtCoderHandle(profile.atcoder_handle);
  const phone = profile.contact_number?.trim() || '';
  // People write things like "ask me" here too, and an empty number only opens an empty dialler
  const dial = phone.replace(/[^\d+]/g, '');
  return (
    <>
      <PanelHeader title="Coding profiles and contact" sub="Coding handles and contact details for this member." className="mb-4" />
      <Row
        icon={<PlatformLogo platform="LeetCode" framed className="h-8 w-8 rounded-lg p-1.5" />}
        label="LeetCode username"
        value={lc}
        empty="Not set"
        status={<SyncStatus sync={analytics?.leetcode} handle={lc} />}
        action={<ProfileLink href={getLeetCodeProfileUrl(lc)} name="LeetCode" handle={lc} />}
      />
      <Row
        icon={<PlatformLogo platform="Codeforces" framed className="h-8 w-8 rounded-lg p-1.5" />}
        label="Codeforces handle"
        value={cf}
        empty="Not set"
        status={<SyncStatus sync={analytics?.codeforces} handle={cf} />}
        action={<ProfileLink href={getCodeforcesProfileUrl(cf)} name="Codeforces" handle={cf} />}
      />
      {hasAtCoderField(profile) && (
        <Row
          icon={<PlatformLogo platform="AtCoder" framed className="h-8 w-8 rounded-lg p-1.5" />}
          label="AtCoder username"
          value={at}
          empty="Not set"
          action={<ProfileLink href={getAtCoderProfileUrl(at)} name="AtCoder" handle={at} />}
        />
      )}
      <Row
        icon={<span className="flex h-8 w-8 items-center justify-center rounded-lg shadow-[inset_0_0_0_1px_var(--hairline)]"><Phone strokeWidth={1.75} className="h-4 w-4" /></span>}
        label="Mobile number"
        value={phone}
        empty="Not provided"
        action={/\d/.test(dial) && <a href={`tel:${dial}`} aria-label={`Call ${phone}`} className={actionClass}>Call</a>}
      />
      <LeetCodeNote own={false} needsAction={Boolean(analytics?.leetcode.connected && analytics.leetcode.status !== 'ok')} className="border-t border-[color:var(--hairline)] pt-4" />
    </>
  );
}
