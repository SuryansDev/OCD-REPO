import type { UserProfile } from '../types';
import type { Viewer } from './viewer';

/** Removes contact details that classmates should not see. */
export function hidePrivateFields(user: UserProfile): UserProfile {
  return { ...user, email: '', contact_number: null, roll_number: null };
}

/**
 * A profile as this viewer may see it. The student, admins, common mentors and
 * the student's own mentors see contact details; everyone else does not.
 */
export async function getVisibleProfile(viewer: Viewer, userId: string): Promise<UserProfile | null> {
  if (userId === viewer.profile.id) return viewer.profile;

  const { data: user } = await viewer.admin.from('users').select('*').eq('id', userId).maybeSingle();
  if (!user || viewer.isAdmin || viewer.isCommonMentor) return user;

  const { data: mentorship } = await viewer.admin
    .from('mentorships')
    .select('id')
    .eq('mentor_id', viewer.profile.id)
    .eq('mentee_id', userId)
    .maybeSingle();
  return mentorship ? user : hidePrivateFields(user);
}
