/** Same shapes and sizes as the real dashboard, so nothing jumps when the data arrives. */
export default function DashboardSkeleton() {
  return (
    <main key="skeleton" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 page-in" aria-busy="true">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2.5">
            <div className="w-64 sm:w-72 h-8 skeleton" />
            <div className="w-48 sm:w-60 h-4 skeleton" />
          </div>
          <div className="hidden sm:block w-28 h-9 skeleton" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card h-[102px] p-4 flex items-center justify-between">
              <div className="space-y-2">
                <div className="w-20 h-3 skeleton" />
                <div className="w-14 h-7 skeleton" />
                <div className="w-16 h-2.5 skeleton" />
              </div>
              <div className="w-10 h-10 skeleton" />
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="card p-6">
          <Header button="w-32" />
          <div className="w-64 max-w-full h-[26px] skeleton mb-4" />
          <div className="flex justify-between gap-3 mb-4">
            <div className="w-60 h-9 skeleton" />
            <div className="hidden sm:block w-48 h-8 skeleton" />
          </div>
          <Rows count={10} height="h-[45px]" />
        </div>
        <div className="space-y-6 min-w-0">
          <div className="card p-6">
            <Header button="w-56" />
            <div className="h-8 skeleton mb-4" />
            <div className="h-8 skeleton mb-3" />
            <div className="h-[72px] skeleton rounded-2xl mb-3" />
            <Rows count={5} height="h-[41px]" />
          </div>
          <div className="card p-6">
            <Header />
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[60px] skeleton" />
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function Header({ button }: { button?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 skeleton" />
        <div className="space-y-2">
          <div className="w-32 h-5 skeleton" />
          <div className="w-20 h-3 skeleton" />
        </div>
      </div>
      {button && <div className={`hidden sm:block h-8 skeleton ${button}`} />}
    </div>
  );
}

function Rows({ count, height }: { count: number; height: string }) {
  return (
    <div className="rounded-xl border border-surface-200 dark:border-surface-800 divide-y divide-surface-200/80 dark:divide-surface-800 overflow-hidden">
      <div className="h-9 bg-surface-100/80 dark:bg-surface-800/80" />
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`flex items-center gap-4 px-4 ${height}`}>
          <div className="w-4 h-4 rounded-full skeleton shrink-0" />
          <div className="h-3.5 skeleton" style={{ width: `${34 + ((i * 17) % 28)}%` }} />
          <div className="ml-auto w-10 h-4 skeleton" />
        </div>
      ))}
    </div>
  );
}
