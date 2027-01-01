export const ATCODER_MIGRATION_HINT =
  'AtCoder is not set up yet. An admin has to run supabase/add_atcoder_and_submissions.sql in the Supabase SQL editor.';

/** Why a question could not be saved. Before the migration the database refuses AtCoder ones. */
export function describeTaskError(error: { code?: string; message: string }, platform: string, prefix: string): string {
  if (platform === 'AtCoder' && error.code === '23514') return ATCODER_MIGRATION_HINT;
  return `${prefix}: ${error.message}`;
}

/** True when a write failed because users.atcoder_handle does not exist yet. */
export function isMissingAtCoderColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && ['PGRST204', '42703'].includes(error.code || '') && error.message?.includes('atcoder_handle'));
}
