'use client';

import { useEffect, useState } from 'react';

/** The last piece starts after 2 seconds and falls for up to 4. */
export const CONFETTI_MS = 6000;

export default function ConfettiCelebration() {
  const [pieces, setPieces] = useState<
    { id: number; left: number; color: string; delay: number; size: number; seconds: number; round: boolean }[]
  >([]);

  useEffect(() => {
    const colors = [
      '#4c6ef5', '#22c55e', '#f59e0b', '#ef4444',
      '#8b5cf6', '#06b6d4', '#ec4899', '#10b981',
    ];

    const newPieces = Array.from({ length: 50 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      color: colors[Math.floor(Math.random() * colors.length)],
      delay: Math.random() * 2,
      size: Math.random() * 8 + 4,
      seconds: 2 + Math.random() * 2,
      round: Math.random() > 0.5,
    }));
    setPieces(newPieces);

    const timeout = setTimeout(() => setPieces([]), CONFETTI_MS);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <>
      {pieces.map((p) => (
        <div
          key={p.id}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.color,
            borderRadius: p.round ? '50%' : '2px',
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.seconds}s`,
          }}
        />
      ))}
    </>
  );
}
