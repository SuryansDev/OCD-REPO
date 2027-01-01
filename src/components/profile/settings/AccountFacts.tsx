import type { ReactNode } from 'react';
import { Calendar, GitBranch, GraduationCap, Hash, Mail, ShieldCheck, type LucideIcon } from 'lucide-react';
import { formatShortDateLabel } from '@/lib/profileAnalytics';
import type { UserProfile, UserRole } from '@/lib/types';
import PanelHeader from '../ui/PanelHeader';

const ROLES: Record<UserRole, string> = { admin: 'Admin', common_mentor: 'Common mentor', user: 'Member' };

function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="grid flex-1 grid-cols-[104px_minmax(0,1fr)] content-center gap-x-3 border-t border-[color:var(--hairline)] py-[7px] text-[13px] leading-5">
      <dt className="flex items-start gap-2 text-surface-500 dark:text-surface-400">
        <Icon aria-hidden="true" strokeWidth={1.75} className="mt-0.5 h-4 w-4 shrink-0" />
        {label}
      </dt>
      <dd className="font-medium text-surface-900 dark:text-surface-100 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export default function AccountFacts({ profile, isOwnProfile }: { profile: UserProfile; isOwnProfile: boolean }) {
  const [name, domain] = (profile.email || '—').split('@');
  return (
    <>
      <PanelHeader title="Personal information" sub={isOwnProfile ? "These details can't be edited here." : 'Account details for this member.'} />
      <dl className="-mb-[7px] mt-4 flex flex-1 flex-col">
        <Fact icon={Mail} label="Email">
          {isOwnProfile || !profile.email ? (
            <EmailText name={name} domain={domain} />
          ) : (
            <a
              href={`mailto:${profile.email}`}
              className="-my-0.5 inline-block rounded py-0.5 text-brand-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-brand-300"
            >
              <EmailText name={name} domain={domain} />
            </a>
          )}
        </Fact>
        <Fact icon={Hash} label="Roll number"><span className="tabular-nums">{profile.roll_number || '—'}</span></Fact>
        <Fact icon={GraduationCap} label="Year">{profile.year === 'Alumni' ? 'Alumni' : profile.year ? `Year ${profile.year}` : '—'}</Fact>
        <Fact icon={GitBranch} label="Branch">{profile.branch || '—'}</Fact>
        <Fact icon={ShieldCheck} label="Role">{ROLES[profile.role] || profile.role}</Fact>
        {profile.created_at && <Fact icon={Calendar} label="Joined"><span className="tabular-nums">{formatShortDateLabel(profile.created_at)}</span></Fact>}
      </dl>
    </>
  );
}

/** Long addresses break before the @, not in the middle of a word. */
function EmailText({ name, domain }: { name: string; domain?: string }) {
  return <>{name}{domain && <><wbr />@{domain}</>}</>;
}
