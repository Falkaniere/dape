import Link from 'next/link';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  back: { href: string; label: string };
  /** On a wide screen the tabs are at the top: a tab of its own needs no way back. */
  isTab?: boolean;
  children?: ReactNode;
}

/** Way back and where the user is, in place of the brand on a phone. */
export function PageHeader({ title, back, isTab = false, children }: Props) {
  return (
    <header className={`sticky top-0 z-10 flex items-center gap-2 bg-mist px-2 pt-2 pb-1 pr-5 lg:pt-6 ${isTab ? 'lg:px-5' : ''}`}>
      <Link href={back.href} aria-label={back.label} className={`flex size-11 flex-none items-center justify-center text-plum ${isTab ? 'lg:hidden' : ''}`}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
      </Link>
      <h1 className="m-0 mr-auto font-heading text-xl font-bold">{title}</h1>
      {children}
    </header>
  );
}
