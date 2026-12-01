import type { CodeforcesAnalytics, LeetCodeAnalytics } from './profileAnalytics';

export interface ExternalPlatformBundle {
  codeforces: CodeforcesAnalytics;
  leetcode: LeetCodeAnalytics;
  fetchedAt: string;
}

interface CachedEntry {
  bundle: ExternalPlatformBundle;
  handleSig: string;
  expiresAt: number;
}

const TTL_MS = 3 * 60 * 1000; // 3 minutes cache for external platform fetches

declare global {
  // eslint-disable-next-line no-var
  var __ocdProfileAnalyticsCache: Map<string, CachedEntry> | undefined;
}

function getStore(): Map<string, CachedEntry> {
  if (!globalThis.__ocdProfileAnalyticsCache) {
    globalThis.__ocdProfileAnalyticsCache = new Map<string, CachedEntry>();
  }
  return globalThis.__ocdProfileAnalyticsCache;
}

export function getHandleSignature(cfHandle?: string | null, lcHandle?: string | null): string {
  return `${(cfHandle || '').trim().toLowerCase()}::${(lcHandle || '').trim().toLowerCase()}`;
}

export function getCachedExternalAnalytics(
  userId: string,
  handleSig: string
): ExternalPlatformBundle | null {
  const store = getStore();
  const entry = store.get(userId);
  if (!entry) return null;
  if (entry.handleSig !== handleSig || Date.now() > entry.expiresAt) {
    store.delete(userId);
    return null;
  }
  return entry.bundle;
}

export function setCachedExternalAnalytics(
  userId: string,
  handleSig: string,
  bundle: ExternalPlatformBundle
): void {
  const store = getStore();
  if (store.size > 200) {
    const firstKey = store.keys().next().value;
    if (firstKey) store.delete(firstKey);
  }
  store.set(userId, {
    bundle,
    handleSig,
    expiresAt: Date.now() + TTL_MS,
  });
}

export function invalidateProfileAnalytics(userId: string): void {
  getStore().delete(userId);
}
