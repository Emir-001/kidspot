export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <path
        d="M16 2.5c-6.1 0-11 4.8-11 10.8 0 7.6 9.1 15.2 10.2 16.1a1.3 1.3 0 0 0 1.6 0C17.9 28.5 27 20.9 27 13.3 27 7.3 22.1 2.5 16 2.5Z"
        fill="var(--primary)"
      />
      <circle cx="16" cy="13" r="5.25" fill="var(--surface)" />
      <path d="M13.4 13.9a2.9 2.9 0 0 0 5.2 0" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** `wordmarkClassName` lets tight layouts (narrow phone headers) hide the text. */
export function Logo({ wordmarkClassName = '' }: { wordmarkClassName?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-ink">
      <LogoMark />
      <span className={wordmarkClassName}>
        Kid<span className="text-primary">Spot</span>
      </span>
    </span>
  );
}
