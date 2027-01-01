/** What a student fills in about themselves. */
export interface ProfileFields {
  roll_number: string;
  year: string;
  branch: string;
  contact_number: string;
  cf_handle: string;
  lc_handle: string;
  atcoder_handle?: string | null;
}

/**
 * Saves the form. An account that exists keeps its role and its approval, whoever it belongs to:
 * only a new one starts as a student who waits for approval. Returns what went wrong, or null.
 */
export async function saveProfile(
  supabase: any,
  user: { id: string; email?: string; user_metadata?: Record<string, any> },
  fields: ProfileFields
): Promise<string | null> {
  const { data, error } = await supabase.from('users').update({ ...fields }).eq('id', user.id).select('id');
  if (error) return error.message;
  if (data?.length) return null;

  const { error: insertError } = await supabase.from('users').insert({
    id: user.id,
    email: user.email,
    full_name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Student',
    role: 'user',
    approval_status: 'pending',
    ...fields,
  });
  return insertError?.message ?? null;
}
