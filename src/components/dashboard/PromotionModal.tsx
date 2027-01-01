'use client';


export default function PromotionModal({ year, onContinue }: { year?: string | null; onContinue: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div role="dialog" aria-modal="true" aria-label="Congratulations" className="bg-white dark:bg-surface-900 rounded-2xl shadow-2xl border border-surface-200 dark:border-surface-800 w-full max-w-sm overflow-hidden text-center p-8 animate-scale-in">
        <div className="w-20 h-20 bg-gradient-to-tr from-brand-400 to-brand-200 rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl shadow-brand-500/30">
          <span className="text-4xl">🚀</span>
        </div>
        <h2 className="text-3xl font-black text-surface-900 dark:text-surface-100 tracking-tight mb-2">Congratulations!</h2>
        <p className="text-surface-600 dark:text-surface-300 mb-8 leading-relaxed">
          You have successfully completed the academic year and have been promoted{year && <> to <strong className="text-brand-600 dark:text-brand-400">Year {year}</strong></>}. Keep up the great work!
        </p>
        <button
          type="button"
          onClick={onContinue}
          autoFocus
          className="btn-primary w-full py-3 text-lg"
        >
          Continue to Dashboard
        </button>
      </div>
    </div>
  );
}
