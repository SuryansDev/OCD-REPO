import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Takes the place of the statement when it cannot be shown: what is wrong and what to do about it. */
export default function Notice({ icon: Icon, title, children, actions, footer }: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="rise max-w-md mx-auto mt-[8vh] text-center">
      <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-300">
        <Icon className="w-5 h-5" />
      </span>
      <h2 className="mt-4 text-lg font-semibold tracking-tight text-surface-900 dark:text-surface-100">{title}</h2>
      <div className="mt-1.5 text-sm leading-6 text-surface-600 dark:text-surface-300">{children}</div>
      {actions && <div className="flex flex-wrap items-center justify-center gap-2 mt-5">{actions}</div>}
      {footer && <div className="mt-5 text-xs leading-5 text-surface-500 dark:text-surface-400">{footer}</div>}
    </section>
  );
}
