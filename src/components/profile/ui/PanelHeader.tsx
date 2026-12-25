import type { ReactNode } from 'react';

interface PanelHeaderProps {
  title: ReactNode;
  sub?: ReactNode;
  /** Filters or a link, on the right. They wrap under the title when there is no room. */
  children?: ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}

export default function PanelHeader({ title, sub, children, as: Heading = 'h2', className = '' }: PanelHeaderProps) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-3 ${className}`}>
      <div className="min-w-0">
        <Heading className="panel-title">{title}</Heading>
        {sub && <p className="panel-sub mt-0.5">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
