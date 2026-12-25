import type { ReactNode } from 'react';

interface SettingRowProps {
  /** A <label> or a heading. */
  label: ReactNode;
  help?: ReactNode;
  /** The control is a 36px field: line the label up with the text in it. */
  field?: boolean;
  children: ReactNode;
}

/** One setting: what it is on the left, its control on the right. Rows are split by a hairline. */
export default function SettingRow({ label, help, field = false, children }: SettingRowProps) {
  return (
    <div className="grid flex-auto content-center gap-x-8 gap-y-2.5 border-t border-[color:var(--hairline)] py-5 sm:grid-cols-[196px_minmax(0,1fr)]">
      <div className={field ? 'sm:pt-2' : ''}>
        {label}
        {help && <div className="mt-0.5 text-[13px] leading-5 text-surface-500 dark:text-surface-400">{help}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export const settingLabel = 'block text-[13px] font-medium leading-5 text-surface-900 dark:text-surface-100';
