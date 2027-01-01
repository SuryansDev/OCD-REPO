'use client';

import Confetti from '@/components/Confetti';
import Navbar from '@/components/Navbar';
import type { UserProfile } from '@/lib/types';

export default function AlumniView({ profile, menteeCount, assignedCount }: {
  profile: UserProfile;
  menteeCount: number;
  assignedCount: number;
}) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 relative overflow-hidden transition-colors duration-150">
        <Confetti />
        <Navbar fullName={profile.full_name} role={profile.role as any} />

        <main className="max-w-4xl mx-auto px-4 py-24 relative z-10 flex flex-col items-center text-center animate-fade-in">
          <div className="w-24 h-24 bg-gradient-to-tr from-amber-400 to-yellow-200 rounded-full flex items-center justify-center mb-8 shadow-2xl shadow-amber-500/30">
            <span className="text-5xl">🎓</span>
          </div>

          <h1 className="text-4xl md:text-5xl font-black text-surface-900 dark:text-surface-100 tracking-tight mb-6">
            Welcome to the <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-yellow-400">Hall of Fame</span>
          </h1>

          <p className="text-lg text-surface-600 dark:text-surface-300 max-w-2xl leading-relaxed mb-12">
            You have successfully completed your journey and are now officially an OCD Alumni.
            Thank you for your incredible service, dedication, and the knowledge you passed down
            to your mentees. OCD will forever remember your legacy!
          </p>

          <div className="grid sm:grid-cols-2 gap-6 w-full max-w-2xl">
            <div className="bg-white/80 dark:bg-surface-900/80 backdrop-blur-sm p-6 rounded-2xl border border-amber-100 dark:border-amber-900/50 shadow-xl shadow-amber-900/5">
              <div className="text-4xl font-black text-amber-600 dark:text-amber-400 mb-2">{menteeCount}</div>
              <div className="text-sm font-bold text-surface-500 dark:text-surface-400 uppercase tracking-wider">Lives Mentored</div>
            </div>
            <div className="bg-white/80 dark:bg-surface-900/80 backdrop-blur-sm p-6 rounded-2xl border border-emerald-100 dark:border-emerald-900/50 shadow-xl shadow-emerald-900/5">
              <div className="text-4xl font-black text-emerald-600 dark:text-emerald-400 mb-2">{assignedCount}</div>
              <div className="text-sm font-bold text-surface-500 dark:text-surface-400 uppercase tracking-wider">Tasks Assigned, Last 6 Months</div>
            </div>
          </div>
        </main>
      </div>
    );
}
