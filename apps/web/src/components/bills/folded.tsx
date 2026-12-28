import type { ReactNode } from 'react';

/** A summary line that opens the rest, with the arrow turning. */
export function Folded({ summary, open = false, children }: { summary: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-t border-line-light">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 text-[17px] [&::-webkit-details-marker]:hidden">
        {summary}
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="flex-none group-open:rotate-180">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      {children}
    </details>
  );
}
