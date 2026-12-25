/** The OCD mark, breathing. For the few waits that have no page layout to preview. */
export default function LogoLoader({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4">
      <span className="flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-xl shadow-brand-500/30">
        <svg
          viewBox="0 0 24 24"
          className="w-9 h-9 overflow-visible"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m8 6-6 6 6 6" className="logo-breathe" style={{ '--dx': '-2px' } as React.CSSProperties} />
          <path d="m16 18 6-6-6-6" className="logo-breathe" style={{ '--dx': '2px' } as React.CSSProperties} />
          <path d="m14.5 4-5 16" />
        </svg>
      </span>
      <span className="text-sm font-semibold text-surface-500 dark:text-surface-400">{label}</span>
    </div>
  );
}
