import { cleanAtCoderHandle, cleanCodeforcesHandle } from '@/lib/handles';
import { hasAtCoderField, type JudgePlatform } from '@/lib/judge';
import type { UserProfile } from '@/lib/types';

/** The handle OCD knows for a judge. Undefined when the database has no place for it yet. */
export function profileHandle(profile: UserProfile, platform: JudgePlatform): string | undefined {
  if (platform === 'Codeforces') return cleanCodeforcesHandle(profile.cf_handle);
  return hasAtCoderField(profile) ? cleanAtCoderHandle(profile.atcoder_handle) : undefined;
}

export type HandleProblem = 'signed_out' | 'not_supported' | 'no_handle' | 'different';

/** Why solves made in this browser would not count, or null when they do. */
export function findHandleProblem(signedInAs: string | null, expected: string | null | undefined): HandleProblem | null {
  if (expected === undefined) return 'not_supported';
  if (!expected) return 'no_handle';
  if (!signedInAs) return 'signed_out';
  return signedInAs.trim().toLowerCase() === expected.trim().toLowerCase() ? null : 'different';
}
