import { ArrowLeft, ExternalLink } from 'lucide-react';
import DarkModeToggle from '@/components/DarkModeToggle';
import PlatformLogo from '@/components/PlatformLogo';
import type { JudgePlatform } from '@/lib/judge';
import { cn } from '@/lib/utils';
import styles from './solve.module.css';

const QUIET_LINK =
  'inline-flex items-center gap-1.5 h-8 px-2 rounded-lg text-xs font-medium text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

export default function SolveHeader({ title, limits, platform, judgeUrl }: {
  title: string;
  limits: string;
  platform: JudgePlatform;
  judgeUrl: string;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/90 dark:bg-surface-900/90 backdrop-blur-md border-b border-surface-200 dark:border-surface-800">
      <div className="flex items-center gap-2 h-12 px-3">
        <a href="/dashboard" className={cn(QUIET_LINK, 'min-w-0 shrink-0')} aria-label="Back to Dashboard">
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className={cn(styles.wide, 'max-w-[9rem]')}>
            <span className="truncate">Dashboard</span>
          </span>
        </a>
        <span aria-hidden="true" className="w-px h-5 bg-surface-200 dark:bg-surface-700" />
        <PlatformLogo platform={platform} framed className="w-5 h-5 ml-1" />
        <h1 className="min-w-0 truncate text-sm font-semibold text-surface-900 dark:text-surface-100" title={title}>
          {title}
        </h1>
        {limits && <span className={cn(styles.wide, 'shrink-0 text-xs text-surface-500 dark:text-surface-400')}>{limits}</span>}

        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          <a href={judgeUrl} target="_blank" rel="noopener noreferrer" className={QUIET_LINK} aria-label={`Open on ${platform}`} title={`Open on ${platform}`}>
            <span className={styles.wide}>{platform}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <DarkModeToggle className="scale-90" />
        </div>
      </div>
    </header>
  );
}
