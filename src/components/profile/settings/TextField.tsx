import type { HTMLAttributes, ReactNode } from 'react';
import SettingRow, { settingLabel } from './SettingRow';

interface TextFieldProps {
  id: string;
  label: string;
  help: string;
  icon: ReactNode;
  /** Sits inside the field, on the right. */
  status?: ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  type?: 'text' | 'tel';
  autoComplete?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  /** What is wrong with the saved value. Read out together with the field. */
  problem?: string | null;
  children?: ReactNode;
}

export default function TextField({ id, label, help, icon, status, value, placeholder, onChange, type = 'text', autoComplete = 'off', inputMode, problem, children }: TextFieldProps) {
  return (
    <SettingRow
      field
      label={<label htmlFor={id} className={settingLabel}>{label}</label>}
      help={<span id={`${id}-help`}>{help}</span>}
    >
      <div
        onClick={(e) => e.currentTarget.querySelector('input')?.focus()}
        className="flex h-11 cursor-text items-center rounded-lg border border-surface-300 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] duration-150 focus-within:!border-brand-500 focus-within:ring-[3px] focus-within:ring-brand-500/20 hover:border-surface-400 dark:border-surface-700 dark:bg-surface-950/50 dark:shadow-none dark:focus-within:!border-brand-400 dark:focus-within:ring-brand-400/20 dark:hover:border-surface-600 sm:h-9"
      >
        <span aria-hidden="true" className="flex w-10 shrink-0 items-center justify-center text-surface-500 dark:text-surface-400 sm:w-9">{icon}</span>
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          aria-describedby={problem ? `${id}-help ${id}-problem` : `${id}-help`}
          onChange={(e) => onChange(e.target.value)}
          className="h-full min-w-0 flex-1 scroll-mb-24 rounded-r-lg bg-transparent pr-3 text-base text-surface-900 outline-none placeholder:text-surface-500 dark:text-surface-100 dark:placeholder:text-surface-400 sm:text-[13px]"
        />
        {status && <span className="flex shrink-0 pr-3 empty:hidden">{status}</span>}
      </div>
      {problem && (
        <p id={`${id}-problem`} className="mt-2 text-[13px] leading-5 text-amber-700 dark:text-amber-400">{problem}</p>
      )}
      {children}
    </SettingRow>
  );
}
