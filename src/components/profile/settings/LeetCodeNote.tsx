import { Eye } from 'lucide-react';

const strong = 'font-medium text-surface-800 dark:text-surface-200';

/** `needsAction`: LeetCode did not answer for the saved name, so this is likely why. */
export default function LeetCodeNote({ own, needsAction, className = '' }: { own: boolean; needsAction: boolean; className?: string }) {
  return (
    <div className={`flex gap-2.5 text-[13px] leading-5 text-surface-500 dark:text-surface-400 ${className}`}>
      <Eye aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${needsAction ? 'text-amber-600 dark:text-amber-400' : ''}`} />
      <div>
        <p className={strong}>{own ? 'Your' : 'The'} LeetCode profile must be public for rankings and task sync</p>
        <p className="mt-0.5 max-w-[84ch]">
          {own ? 'Set your' : 'Their'} <span className={strong}>LeetCode profile and submission history</span> {own ? 'to' : 'must be set to'}{' '}
          <span className={strong}>Public</span> in {own ? 'your' : 'the'} LeetCode account&apos;s privacy settings. If they are private, we can&apos;t pull contest ratings or
          questions solved, or verify assigned tasks.
        </p>
      </div>
    </div>
  );
}
