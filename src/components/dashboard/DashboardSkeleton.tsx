'use client';


export default function DashboardSkeleton() {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
        <div className="h-16 border-b border-surface-200/70 dark:border-surface-800/80 glass-card">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 skeleton rounded-xl" />
              <div className="w-24 h-5 skeleton" />
            </div>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 skeleton rounded-xl" />
              <div className="w-9 h-9 skeleton rounded-xl" />
            </div>
          </div>
        </div>
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card p-4 space-y-2">
                <div className="w-20 h-3 skeleton" />
                <div className="w-16 h-7 skeleton" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="card p-6 space-y-4">
              <div className="w-40 h-6 skeleton" />
              <div className="space-y-2.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 skeleton" />
                ))}
              </div>
            </div>
            <div className="card p-6 space-y-4">
              <div className="w-40 h-6 skeleton" />
              <div className="h-16 skeleton" />
              <div className="space-y-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-11 skeleton" />
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
}
