/** Remembers the page while Google signs somebody in. Supabase only accepts the exact callback address, so it cannot go in there. */
export const NEXT_COOKIE = 'ocd-next';

/** Where to go after signing in, or null. Only pages of this site that need it: the address may come from a stranger's link. */
export function readNextPath(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 300 || /[\\\s]/.test(raw)) return null;
  return /^\/(?:solve|contests|profile)(?:[/?]|$)/.test(raw) ? raw : null;
}
