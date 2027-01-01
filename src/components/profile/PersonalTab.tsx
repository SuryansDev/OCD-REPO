'use client';

import type { CSSProperties } from 'react';
import { ArrowUpRight, Phone } from 'lucide-react';
import PlatformLogo from '@/components/PlatformLogo';
import { cleanAtCoderHandle, cleanCodeforcesHandle, cleanLeetCodeHandle, getAtCoderProfileUrl, getCodeforcesProfileUrl, getLeetCodeProfileUrl, isWrongLink } from '@/lib/handles';
import { hasAtCoderField } from '@/lib/judge';
import type { ProfileAnalyticsPayload } from '@/lib/profileAnalytics';
import type { UserProfile } from '@/lib/types';
import { isHandleEdited, syncFor } from './profileState';
import AccountFacts from './settings/AccountFacts';
import ContactView from './settings/ContactView';
import LeetCodeNote from './settings/LeetCodeNote';
import { MenteeCount, MentorshipOverview, MentorshipPending, People, PeopleHeading, WhoSeesNames } from './settings/Mentorship';
import SaveBar from './settings/SaveBar';
import SyncStatus from './settings/SyncStatus';
import TextField from './settings/TextField';
import PanelHeader from './ui/PanelHeader';

const step = (i: number) => ({ '--i': i }) as CSSProperties;

/** Under a handle: where it leads, or what saving it empty does. */
function HandleNote({ href, name, text, handle, saved }: { href: string | null; name: string; text: string; handle: string; saved: string }) {
  if (!href) {
    const note = isWrongLink(text, handle) ? `This is not the link of a ${name} profile.` : saved && `Saving will unlink ${saved} from your profile.`;
    return note ? <p className="mt-2 text-[13px] leading-5 text-surface-500 dark:text-surface-400">{note}</p> : null;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group mt-1.5 inline-block rounded py-0.5 text-[13px] leading-5 text-surface-600 transition-colors [overflow-wrap:anywhere] hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-surface-300 dark:hover:text-brand-300"
    >
      View {handle} on {name}
      <ArrowUpRight aria-hidden="true" className="-mt-0.5 ml-1 inline h-3.5 w-3.5 text-surface-500 transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px dark:text-surface-400" />
    </a>
  );
}

export interface HandleFields {
  lc: string;
  cf: string;
  at: string;
  contact: string;
}

interface PersonalTabProps {
  profile: UserProfile;
  analytics: ProfileAnalyticsPayload | null;
  analyticsFailed: boolean;
  isOwnProfile: boolean;
  viewerIsAdmin: boolean;
  canEdit: boolean;
  fields: HandleFields;
  onChange: (change: Partial<HandleFields>) => void;
  hasChanges: boolean;
  saving: boolean;
  saveSuccess: boolean;
  saveError: string | null;
  onSave: () => void;
}

export default function PersonalTab({
  profile,
  analytics,
  analyticsFailed,
  isOwnProfile,
  viewerIsAdmin,
  canEdit,
  fields,
  onChange,
  hasChanges,
  saving,
  saveSuccess,
  saveError,
  onSave,
}: PersonalTabProps) {
  const firstName = profile.full_name?.split(' ')[0] || 'this member';
  const mentorship = analytics?.mentorship;
  const seesNames = Boolean(analytics?.viewerPermissions.canViewMentorshipDetails);

  if (!canEdit) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <section className="panel rise p-4 sm:p-5 lg:col-span-8">
          <ContactView profile={profile} analytics={analytics} />
        </section>
        <section className="panel rise flex flex-col p-4 sm:p-5 lg:col-span-4" style={step(1)}>
          <AccountFacts profile={profile} isOwnProfile={false} />
        </section>
        <section className="panel rise p-4 sm:p-5 lg:col-span-12" style={step(2)}>
          {mentorship ? <MentorshipOverview mentorship={mentorship} firstName={firstName} canViewDetails={seesNames} /> : <MentorshipPending failed={analyticsFailed} />}
        </section>
      </div>
    );
  }

  const lc = cleanLeetCodeHandle(fields.lc);
  const cf = cleanCodeforcesHandle(fields.cf);
  const savedLc = cleanLeetCodeHandle(profile.lc_handle);
  const savedCf = cleanCodeforcesHandle(profile.cf_handle);
  const at = cleanAtCoderHandle(fields.at);
  const savedAt = cleanAtCoderHandle(profile.atcoder_handle);
  // The column is missing until its migration has been run
  const hasAtCoder = hasAtCoderField(profile);
  const lcEdited = isHandleEdited(fields.lc, profile.lc_handle, cleanLeetCodeHandle);
  const cfEdited = isHandleEdited(fields.cf, profile.cf_handle, cleanCodeforcesHandle);
  const atEdited = hasAtCoder && isHandleEdited(fields.at, profile.atcoder_handle, cleanAtCoderHandle);
  const contactEdited = fields.contact.trim() !== (profile.contact_number || '');
  const changed = [
    lcEdited && 'LeetCode username',
    cfEdited && 'Codeforces handle',
    atEdited && 'AtCoder username',
    contactEdited && 'Mobile number',
  ].filter((name): name is string => Boolean(name));
  // Saved, and the stats of the new handles are on their way
  const syncing = saving && saveSuccess;
  const failed = (sync?: { status: string }) => Boolean(sync && sync.status !== 'ok') && !syncing;
  const lcFailed = failed(syncFor(analytics?.leetcode, savedLc)) && !lcEdited;
  const cfFailed = failed(syncFor(analytics?.codeforces, savedCf)) && !cfEdited;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      <section className="panel rise flex flex-col lg:col-span-8">
        <PanelHeader
          title="Coding profiles and contact"
          sub={
            isOwnProfile
              ? 'Update your coding handles or mobile number anytime. Saving re-syncs your stats automatically.'
              : viewerIsAdmin
                ? 'You are viewing this member as an admin. You can correct their handles or contact details if needed.'
                : undefined
          }
          className="px-4 pb-4 pt-4 sm:px-5 sm:pt-5"
        />
        <form
          className="flex flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (hasChanges && !saving) onSave();
          }}
        >
          <div className="flex flex-1 flex-col px-4 sm:px-5">
            <TextField
              id="profile-lc"
              label="LeetCode username"
              help="Username or profile link"
              icon={<PlatformLogo platform="LeetCode" framed className="h-5 w-5" />}
              status={<SyncStatus sync={analytics?.leetcode} handle={savedLc} edited={lcEdited} checking={syncing} />}
              problem={lcFailed ? analytics?.leetcode.errorMsg : null}
              value={fields.lc}
              placeholder="e.g. johndoe"
              onChange={(next) => onChange({ lc: next })}
            >
              <HandleNote href={getLeetCodeProfileUrl(lc)} name="LeetCode" text={fields.lc} handle={lc} saved={savedLc} />
              <LeetCodeNote own={isOwnProfile} needsAction={lcFailed} className="mt-3" />
            </TextField>

            <TextField
              id="profile-cf"
              label="Codeforces handle"
              help="Handle or profile link"
              icon={<PlatformLogo platform="Codeforces" framed className="h-5 w-5" />}
              status={<SyncStatus sync={analytics?.codeforces} handle={savedCf} edited={cfEdited} checking={syncing} />}
              problem={cfFailed ? analytics?.codeforces.errorMsg : null}
              value={fields.cf}
              placeholder="e.g. tourist"
              onChange={(next) => onChange({ cf: next })}
            >
              <HandleNote href={getCodeforcesProfileUrl(cf)} name="Codeforces" text={fields.cf} handle={cf} saved={savedCf} />
            </TextField>

            {hasAtCoder && (
              <TextField
                id="profile-at"
                label="AtCoder username"
                help="Optional, for AtCoder questions"
                icon={<PlatformLogo platform="AtCoder" framed className="h-5 w-5" />}
                status={<SyncStatus edited={atEdited} />}
                value={fields.at}
                placeholder="e.g. tourist"
                onChange={(next) => onChange({ at: next })}
              >
                <HandleNote href={getAtCoderProfileUrl(at)} name="AtCoder" text={fields.at} handle={at} saved={savedAt} />
              </TextField>
            )}

            <TextField
              id="profile-contact"
              label="Mobile number"
              help="Visible to all members"
              type="tel"
              inputMode="tel"
              autoComplete={isOwnProfile ? 'tel' : 'off'}
              icon={<Phone strokeWidth={1.75} className="h-4 w-4" />}
              status={<SyncStatus edited={contactEdited} />}
              value={fields.contact}
              placeholder="e.g. +91 9876543210"
              onChange={(next) => onChange({ contact: next })}
            />
          </div>

          <SaveBar
            changed={changed}
            saving={saving}
            saved={saveSuccess}
            error={saveError}
            saveLabel={isOwnProfile ? 'Save changes' : `Save ${profile.full_name?.split(' ')[0] || 'User'}'s handles`}
            onDiscard={() => onChange({ lc: profile.lc_handle ?? '', cf: profile.cf_handle ?? '', at: profile.atcoder_handle ?? '', contact: profile.contact_number ?? '' })}
          />
        </form>
      </section>

      <div className="flex flex-col gap-4 lg:col-span-4">
        <section className="panel rise flex flex-col p-4 sm:p-5" style={step(1)}>
          <AccountFacts profile={profile} isOwnProfile={isOwnProfile} />
        </section>
        <section className="panel rise flex flex-1 flex-col p-4 sm:p-5" style={step(2)}>
          {mentorship ? (
            <>
              <h2 className="panel-title">Mentorship</h2>
              <MenteeCount count={mentorship.menteesCount} mentor={isOwnProfile ? null : firstName} />
              {seesNames && (
                <div className="mt-4 border-t border-[color:var(--hairline)] pt-4">
                  <PeopleHeading title="Mentors" count={mentorship.mentors.length} />
                  <People people={mentorship.mentors} kind="mentor" />
                </div>
              )}
              <WhoSeesNames whose={isOwnProfile ? 'you, your' : `${firstName}, their`} className="mt-auto pt-4" />
            </>
          ) : (
            <MentorshipPending failed={analyticsFailed} />
          )}
        </section>
      </div>

      {/* Full width, because a mentor can have many */}
      {mentorship && seesNames && mentorship.mentees.length > 0 && (
        <section className="panel rise p-4 sm:p-5 lg:col-span-12" style={step(3)}>
          <PanelHeader title="Mentees" sub={`${mentorship.mentees.length} ${mentorship.mentees.length === 1 ? 'person' : 'people'} mentored by ${isOwnProfile ? 'you' : firstName}`} />
          <People people={mentorship.mentees} kind="mentee" className="gap-x-10 sm:grid-cols-2 lg:grid-cols-3" />
        </section>
      )}
    </div>
  );
}
