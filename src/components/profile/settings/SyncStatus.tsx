import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { syncFor } from '../profileState';

interface PlatformSync {
  handle: string | null;
  connected: boolean;
  status: string;
  errorMsg?: string | null;
}

interface SyncStatusProps {
  /** What the last sync found. */
  sync?: PlatformSync;
  /** The saved handle now. A sync of an older one says nothing about it. */
  handle?: string;
  edited?: boolean;
  checking?: boolean;
}

/** Whether the platform answered for this handle. */
export default function SyncStatus({ sync, handle = '', edited = false, checking = false }: SyncStatusProps) {
  const base = 'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap';
  if (edited) {
    return (
      <span className={`${base} text-surface-500 dark:text-surface-400`}>
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Edited
      </span>
    );
  }
  if (checking && handle) {
    return (
      <span className={`${base} text-surface-500 dark:text-surface-400`}>
        <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> Checking
      </span>
    );
  }
  const found = syncFor(sync, handle);
  if (!found) return null;
  return found.status === 'ok' ? (
    <span className={`${base} text-emerald-700 dark:text-emerald-400`}>
      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> Verified
    </span>
  ) : (
    <span className={`${base} text-amber-700 dark:text-amber-400`}>
      <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" /> Needs attention
    </span>
  );
}
