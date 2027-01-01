import { signedInUserId } from '@/lib/signedInUser';

/**
 * Keeps what a page last showed, so coming back to it is instant while fresh data loads.
 * Memory only: it is gone after a reload, and `clearDashboardCache` empties it on sign-out.
 * It belongs to one person: nothing is kept for nobody, and the next person starts empty.
 */
const pages = new Map<string, unknown>();
let owner: string | null = null;

/** Empties the cache when someone else is signed in by now. */
function signedInOwner(): string | null {
  const now = signedInUserId();
  if (now !== owner) {
    pages.clear();
    owner = now;
  }
  return owner;
}

export function getPageCache<T>(key: string): T | null {
  return signedInOwner() ? ((pages.get(key) as T | undefined) ?? null) : null;
}

/** `userId`: who the data was loaded for, when the caller knows. An answer that came too late is not kept. */
export function setPageCache<T>(key: string, value: T, userId?: string): void {
  const now = signedInOwner();
  if (now && (!userId || userId === now)) pages.set(key, value);
}

export function clearPageCache(): void {
  pages.clear();
}
