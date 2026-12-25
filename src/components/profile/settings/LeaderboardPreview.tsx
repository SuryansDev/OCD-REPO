import type { CSSProperties } from 'react';
import { getCFRatingTier } from '@/lib/ratingColors';
import { tierColor } from '../rating/scale';
import PanelHeader from '../ui/PanelHeader';
import styles from './settings.module.css';

// Made-up members, one per tier. The tier comes from the rating, as it does in the leaderboard.
const SAMPLE = [
  { name: 'tourist', rating: 3412 },
  { name: 'candidate_master', rating: 1964 },
  { name: 'expert_dev', rating: 1718 },
  { name: 'specialist', rating: 1486 },
  { name: 'newbie_coder', rating: 1073 },
];

/** How the rating colours change the leaderboard. */
export default function LeaderboardPreview({ colors }: { colors: boolean }) {
  return (
    <>
      <PanelHeader title="Leaderboard preview" sub="How names will look, with sample members." />
      <table className="mt-3 w-full flex-1 text-[13px] leading-5">
        <thead>
          <tr className="text-xs text-surface-500 dark:text-surface-400 [&>th]:pb-2 [&>th]:font-medium">
            <th scope="col" className="w-8 text-left"><span aria-hidden="true">#</span><span className="sr-only">Rank</span></th>
            <th scope="col" className="text-left">Name</th>
            <th scope="col" className="text-right">CF rating</th>
          </tr>
        </thead>
        <tbody>
          {SAMPLE.map(({ name, rating }, i) => {
            const tier = getCFRatingTier(rating);
            const color = { color: colors ? tierColor(tier) : undefined, '--i': i } as CSSProperties;
            return (
              <tr key={name} title={tier.label} className="border-t border-[color:var(--hairline)] [&>td]:py-2">
                <td className="tabular-nums text-surface-500 dark:text-surface-400">{i + 1}</td>
                <td className={`font-medium text-surface-900 dark:text-surface-100 ${styles.tint}`} style={color}>
                  {/* The top tier keeps its first letter in black or white, as on Codeforces */}
                  {tier.isLegendaryGM ? <><span className="text-surface-900 dark:text-surface-100">{name[0]}</span>{name.slice(1)}</> : name}
                </td>
                <td className={`text-right font-medium tabular-nums text-surface-900 dark:text-surface-100 ${styles.tint}`} style={color}>{rating}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p key={String(colors)} role="status" className={`${styles.swap} border-t border-[color:var(--hairline)] pt-3 text-xs leading-4 text-surface-500 dark:text-surface-400`}>
        {colors ? 'Each name takes the color of its Codeforces tier.' : 'Standard text color for everyone (the default).'}
      </p>
    </>
  );
}
