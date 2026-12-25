import { useId } from 'react';
import styles from './streak.module.css';

/** `lit`: the streak is safe. `low`: nothing solved yet today. `out`: no streak. */
export type FlameState = 'lit' | 'low' | 'out';

const BODY =
  'M17.2 1.6c.9 5 3.6 7.6 6.300 10.700 2.700 3.100 5 6.300 5 11.200C28.500 31 22.900 36.500 16 36.500S3.500 31 3.500 23.700c0-4.700 2.300-8.200 5.200-11 .2 2.700 1.100 4.500 2.900 5.300C10.600 11.900 12.600 5.600 17.200 1.600Z';
const CORE = 'M16.500 19.200c.6 3 4.900 4.700 4.900 9.300 0 3.600-2.400 6-5.400 6s-5.400-2.300-5.400-5.700c0-2.100.9-3.600 2.200-4.900.3 1.200.9 2 1.900 2.200-.3-2.600.3-5.100 1.800-6.900Z';

/** Burns low as an outline with only its core alight, and goes out to a grey outline. */
export default function Flame({ state }: { state: FlameState }) {
  const id = useId().replace(/:/g, '');
  return (
    <span aria-hidden="true" className={`${styles.flame} ${styles[state]}`}>
      <svg viewBox="0 0 32 38" fill="none" strokeWidth="1.75" strokeLinejoin="round">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbbf24" />
            <stop offset="0.45" stopColor="#f97316" />
            <stop offset="1" stopColor="#ea3a12" />
          </linearGradient>
        </defs>
        <path className={styles.body} d={BODY} fill={state === 'lit' ? `url(#${id})` : undefined} />
        <path className={styles.core} d={CORE} />
      </svg>
    </span>
  );
}
