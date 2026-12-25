import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import styles from './settings.module.css';

interface SaveBarProps {
  /** Names of the fields with unsaved changes. */
  changed: string[];
  saving: boolean;
  saved: boolean;
  error: string | null;
  saveLabel: string;
  onDiscard: () => void;
}

/** The foot of the form: what state it is in, and what can be done about it. */
export default function SaveBar({ changed, saving, saved, error, saveLabel, onDiscard }: SaveBarProps) {
  const dirty = changed.length > 0;
  const failure = dirty ? error : null;
  const idle = !dirty && !saving && !saved;

  let state: { key: string; icon: ReactNode; text: string; detail?: string; tone: string };
  if (saving) {
    state = {
      key: saved ? 'syncing' : 'saving',
      icon: <Loader2 className="h-4 w-4 animate-spin" />,
      text: saved ? 'Saved, syncing stats…' : 'Saving…',
      tone: 'text-surface-600 dark:text-surface-300',
    };
  } else if (failure) {
    state = { key: 'error', icon: <AlertCircle className="h-4 w-4" />, text: failure, tone: 'text-red-700 dark:text-red-400' };
  } else if (dirty) {
    state = {
      key: 'dirty',
      icon: <span className="m-1 h-2 w-2 rounded-full bg-amber-500" />,
      text: changed.length === 1 ? '1 unsaved change' : `${changed.length} unsaved changes`,
      detail: changed.join(', '),
      tone: 'text-surface-900 dark:text-surface-100',
    };
  } else if (saved) {
    state = { key: 'saved', icon: <CheckCircle2 className="h-4 w-4" />, text: 'Saved', tone: 'text-emerald-700 dark:text-emerald-400' };
  } else {
    state = { key: 'idle', icon: null, text: 'No changes to save', tone: 'text-surface-500 dark:text-surface-400' };
  }

  return (
    <div
      className={`z-10 flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-b-2xl border-t border-[color:var(--hairline)] bg-surface-50 px-4 py-3 dark:bg-surface-850 sm:px-5 ${
        idle ? '' : 'sticky bottom-0'
      }`}
    >
      <div id="profile-save-state" role="status" className={`min-w-0 text-[13px] leading-5 sm:flex-1 sm:basis-40 ${dirty ? 'basis-full' : 'flex-1'}`}>
        <p key={state.key} className={`${styles.swap} flex items-start gap-2 font-medium ${state.tone}`}>
          {state.icon && <span aria-hidden="true" className="flex h-5 shrink-0 items-center">{state.icon}</span>}
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {state.text}
            {state.detail && <span className="ml-2 hidden font-normal text-surface-500 dark:text-surface-400 sm:inline">{state.detail}</span>}
          </span>
        </p>
      </div>
      <div className={`flex items-center gap-2 ${dirty ? 'w-full sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none' : ''}`}>
        {dirty && !saving && (
          <button
            type="button"
            onClick={onDiscard}
            className={`${styles.swap} h-11 rounded-lg px-3 text-[13px] font-medium text-surface-600 shadow-[inset_0_0_0_1px_var(--hairline)] transition-colors sm:shadow-none hover:bg-surface-200/60 hover:text-surface-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-surface-300 dark:hover:bg-surface-800 dark:hover:text-white sm:h-9`}
          >
            Discard
          </button>
        )}
        {/* aria-disabled keeps the focus on the button while the save runs */}
        <button
          type="submit"
          aria-disabled={saving || !dirty}
          aria-describedby="profile-save-state"
          className="h-11 rounded-lg px-4 text-[13px] font-medium transition-[background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-50 aria-disabled:cursor-not-allowed aria-disabled:bg-surface-200/70 aria-disabled:text-surface-500 aria-[disabled=false]:bg-brand-700 aria-[disabled=false]:text-white aria-[disabled=false]:shadow-[0_1px_2px_rgba(15,23,42,0.2),inset_0_1px_0_rgba(255,255,255,0.16)] aria-[disabled=false]:hover:bg-brand-800 aria-[disabled=false]:active:scale-[0.98] dark:focus-visible:ring-offset-surface-850 dark:aria-disabled:bg-surface-800 dark:aria-disabled:text-surface-400 sm:h-9 sm:px-3.5"
        >
          {saving ? (saved ? 'Syncing…' : 'Saving…') : saveLabel}
        </button>
      </div>
    </div>
  );
}
