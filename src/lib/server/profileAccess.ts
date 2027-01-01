import type { UserProfile } from '../types';
import type { Viewer } from './viewer';

/** What members see of each other, contact details included. A column that is added later is not shown by itself. */
const SHARED_COLUMNS = [
  'id',
  'full_name',
  'email',
  'year',
  'branch',
  'roll_number',
  'contact_number',
  'cf_handle',
  'lc_handle',
  // Missing until its migration has been run, so it is picked here and not in the query
  'atcoder_handle',
  'role',
  'approval_status',
  'created_at',
] as const;

/** Whether there is a profile of them for the viewer. */
export const canSeeProfile = ({ profile, isAdmin }: Viewer, target: Pick<UserProfile, 'id' | 'role' | 'approval_status'>): boolean =>
  isAdmin || target.id === profile.id || (target.role !== 'admin' && target.approval_status === 'approved');

/** The part of somebody's row that the viewer may see, or null when there is no profile for them. */
export function visibleProfile(viewer: Viewer, target: UserProfile | null | undefined): UserProfile | null {
  if (!target || !canSeeProfile(viewer, target)) return null;
  if (viewer.isAdmin || target.id === viewer.profile.id) return target;
  return Object.fromEntries(SHARED_COLUMNS.filter((column) => column in target).map((column) => [column, target[column]])) as unknown as UserProfile;
}
