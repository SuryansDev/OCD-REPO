import type { CSSProperties, ReactNode } from 'react';

interface StatProps {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** A label, a number and a line about it. Goes inside a <dl>. */
export default function Stat({ label, value, note, className = '', style }: StatProps) {
  return (
    <div className={`min-w-0 ${className}`} style={style}>
      <dt className="stat-label">{label}</dt>
      <dd className="stat-value mt-1">{value}</dd>
      {note && <dd className="stat-note mt-0.5">{note}</dd>}
    </div>
  );
}
