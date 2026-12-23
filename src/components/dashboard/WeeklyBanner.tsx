'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { WeekInfo } from '@/lib/dashboardCache';

const pad = (n: number) => String(n).padStart(2, '0');

function Countdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(0, Math.floor((Date.parse(endsAt) - now) / 1000));
  const units = [
    { label: 'days', value: String(Math.floor(left / 86400)) },
    { label: 'hrs', value: pad(Math.floor(left / 3600) % 24) },
    { label: 'min', value: pad(Math.floor(left / 60) % 60) },
    { label: 'sec', value: pad(left % 60) },
  ];

  return (
    <div className="flex gap-1.5" role="timer" aria-label="Time until the board resets">
      {units.map((u) => (
        <div key={u.label} className="w-11 rounded-xl bg-white/15 ring-1 ring-white/20 py-1.5 text-center overflow-hidden">
          <div key={u.value} className="text-lg leading-none font-black tabular-nums motion-safe:animate-tick">{u.value}</div>
          <div className="text-[10px] font-semibold text-white/75 mt-1">{u.label}</div>
        </div>
      ))}
    </div>
  );
}

// Left to right: silver, gold, bronze
const STEPS = [
  { place: 1, medal: '🥈', height: 'h-14', delay: '0.15s', look: 'from-slate-200 to-slate-400 text-slate-900' },
  { place: 0, medal: '🥇', height: 'h-20', delay: '0.35s', look: 'from-amber-200 to-amber-400 text-amber-950' },
  { place: 2, medal: '🥉', height: 'h-10', delay: '0s', look: 'from-orange-300 to-orange-500 text-orange-950' },
];

/** Countdown to Monday's reset, over last week's top three. */
export default function WeeklyBanner({ week }: { week: WeekInfo | null }) {
  const winners = week?.last_winners || [];

  return (
    <div className="relative overflow-hidden rounded-2xl mb-3 bg-gradient-to-br from-brand-600 via-indigo-600 to-purple-700 text-white shadow-lg shadow-brand-500/25 animate-scale-in">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="text-base font-black">Everyone starts at zero on Monday</h3>
          <p className="text-xs text-white/80 mt-0.5">Most assigned problems solved this week wins.</p>
        </div>
        {week?.ends_at && <Countdown endsAt={week.ends_at} />}
      </div>

      {winners.length > 0 && (
        <div className="px-4 pt-2 bg-black/15">
          <p className="text-xs font-bold text-white/85 text-center">Last week&apos;s winners</p>
          <div className="grid grid-cols-3 gap-2 items-end max-w-sm mx-auto">
            {STEPS.map(({ place, medal, height, delay, look }) => {
              const winner = winners[place];
              if (!winner) return <div key={place} />;
              return (
                <div key={place} className="min-w-0 text-center pt-2">
                  <div className="text-2xl motion-safe:animate-medal" style={{ animationDelay: delay }}>{medal}</div>
                  <Link
                    href={`/profile?id=${winner.user_id}`}
                    className="block truncate text-xs font-bold hover:underline mt-0.5 mb-1.5"
                    title={winner.full_name}
                  >
                    {winner.full_name}
                  </Link>
                  <div
                    className={`${height} rounded-t-xl bg-gradient-to-b ${look} flex flex-col items-center justify-center origin-bottom motion-safe:animate-podium`}
                    style={{ animationDelay: delay }}
                  >
                    <span className="text-lg leading-none font-black tabular-nums">{winner.solved}</span>
                    {place !== 2 && <span className="text-[10px] font-bold opacity-80 mt-0.5">solved</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
