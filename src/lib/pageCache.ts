/**
 * Keeps what a page last showed, so coming back to it is instant while fresh data loads.
 * Memory only: it is gone after a reload, and `clearDashboardCache` empties it on sign-out.
 */
const pages = new Map<string, unknown>();

export function getPageCache<T>(key: string): T | null {
  return (pages.get(key) as T | undefined) ?? null;
}

export function setPageCache<T>(key: string, value: T): void {
  pages.set(key, value);
}

export function clearPageCache(): void {
  pages.clear();
}
