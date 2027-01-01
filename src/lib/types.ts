export type UserRole = 'admin' | 'common_mentor' | 'user';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type Platform = 'Codeforces' | 'LeetCode' | 'AtCoder' | 'YouTube' | 'CSES';
export type ContestPlatform = 'Codeforces' | 'AtCoder' | 'CodeChef' | 'LeetCode';
export type ContestPhase = 'live' | 'upcoming';
export type TaskStatus = 'Pending' | 'Completed';
export type ScheduledTaskStatus = 'pending' | 'rolled_out' | 'cancelled';

export interface UpcomingContest {
  id: string;
  platform: ContestPlatform;
  name: string;
  url: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  phase: ContestPhase;
  ratedInfo?: string | null;
}

export interface PlatformFetchStatus {
  platform: ContestPlatform;
  ok: boolean;
  count: number;
  stale?: boolean;
  error?: string;
}

export interface ContestsApiResponse {
  contests: UpcomingContest[];
  platformStatuses: PlatformFetchStatus[];
  fetchedAt: string;
  cached: boolean;
}

export interface ScheduledTask {
  id: number;
  mentor_id: string;
  platform: Platform;
  problem_slug_or_id: string;
  target_year?: string | null;
  scheduled_date: string;
  status: ScheduledTaskStatus;
  created_at: string;
  rolled_out_at?: string | null;
  mentor?: {
    id: string;
    full_name: string;
    role?: string;
  };
}

export type SheetScheduleStatus = 'active' | 'paused' | 'completed' | 'cancelled';

/** One rating of the CP-31 sheet, rolling out one question a day. */
export interface SheetSchedule {
  id: number;
  mentor_id: string;
  sheet: 'CP31';
  rating: number;
  /** '1'..'4', 'all', or null for the mentor's own cohort. */
  target_year: string | null;
  start_date: string;
  /** Also the number of questions already rolled out. */
  next_index: number;
  last_rollout_date: string | null;
  status: SheetScheduleStatus;
  created_at: string;
  mentor?: { id: string; full_name: string };
  /** Whether the person looking may pause, resume or stop it. */
  can_manage?: boolean;
}

export interface UserProfile {
  id: string;
  role: UserRole;
  approval_status: ApprovalStatus;
  full_name: string;
  email: string;
  year: string | null;
  branch: string | null;
  contact_number: string | null;
  roll_number: string | null;
  cf_handle: string | null;
  lc_handle: string | null;
  /** Missing until add_atcoder_and_submissions.sql has been run. */
  atcoder_handle?: string | null;
  created_at: string;
  just_promoted?: boolean;
  /** Missing until add_mentor_availability.sql has been run. */
  accepting_mentees?: boolean;
}

/** Someone a student can ask to be their mentor. */
export interface MentorOption extends Pick<UserProfile, 'id' | 'full_name' | 'role' | 'year'> {
  mentee_count: number;
  accepting: boolean;
}

export interface Mentorship {
  id: number;
  mentor_id: string;
  mentee_id: string;
  created_at: string;
}

export interface MentorshipRequest {
  id: number;
  mentor_id: string;
  mentee_id: string;
  status: ApprovalStatus;
  created_at: string;
}

export interface Task {
  id: number;
  assigned_by: string;
  assigned_to: string;
  platform: Platform;
  problem_slug_or_id: string;
  status: TaskStatus;
  assigned_date: string;
  completed_at: string | null;
  created_at: string;
}

// Extended types for joined queries
export interface TaskWithMentee extends Task {
  mentee: Pick<UserProfile, 'id' | 'full_name' | 'email' | 'cf_handle' | 'lc_handle'>;
}

export interface MentorshipWithMentee extends Mentorship {
  mentee: Pick<UserProfile, 'id' | 'full_name' | 'email' | 'cf_handle' | 'lc_handle'>;
}

export type PlatformSyncStatus = 'ok' | 'private_or_not_found' | 'not_found_or_private' | 'missing' | 'error' | 'unknown';

export interface UserStats {
  id?: number;
  user_id: string;
  lc_rating?: number | null;
  lc_total_solved?: number | null;
  lc_latest_contest_name?: string | null;
  lc_latest_contest_rank?: number | null;
  lc_latest_contest_rating?: number | null;
  lc_latest_contest_solved?: number | null;
  lc_latest_contest_date?: string | null;
  
  cf_rating?: number | null;
  cf_max_rating?: number | null;
  cf_total_solved?: number | null;
  cf_latest_contest_name?: string | null;
  cf_latest_contest_rank?: number | null;
  cf_latest_contest_rating?: number | null;
  cf_latest_contest_date?: string | null;
  
  current_streak?: number;
  max_streak?: number;
  last_solve_date?: string | null;
  synced_at?: string;

  // Sync Diagnostics
  lc_status?: PlatformSyncStatus;
  lc_error_msg?: string | null;
  cf_status?: PlatformSyncStatus;
  cf_error_msg?: string | null;

  user?: UserProfile;
}

