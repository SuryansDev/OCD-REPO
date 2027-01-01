import { isWrongLink } from '@/lib/handles';
import type { HandleFields } from './PersonalTab';

interface PlatformSync {
  handle: string | null;
  connected: boolean;
  status: string;
  errorMsg?: string | null;
}

/** What the last sync found, if it was about the handle that is saved now. An older one says nothing about it. */
export function syncFor<T extends PlatformSync>(sync: T | undefined, handle: string | null | undefined): T | undefined {
  return sync?.connected && handle && sync.handle?.toLowerCase() === handle.toLowerCase() ? sync : undefined;
}

/** Whether there is something to save. A link without a handle counts, so that saving it says what is wrong with it. */
export function isHandleEdited(text: string, saved: string | null | undefined, clean: (raw?: string | null) => string): boolean {
  return clean(text) !== clean(saved) || (text !== (saved ?? '') && isWrongLink(text, clean(text)));
}

/** What is still unsaved once `sent` has been saved: a field that was typed in since then keeps its text. */
export function editsAfterSave(now: Partial<HandleFields>, sent: HandleFields): Partial<HandleFields> {
  return Object.fromEntries(Object.entries(now).filter(([field, text]) => text !== sent[field as keyof HandleFields]));
}

/** The database and the stats both send the profile. One of them may leave something out. */
export const mergeProfile = <T extends { id: string }>(now: T | null, next: T): T => (now?.id === next.id ? { ...now, ...next } : next);
