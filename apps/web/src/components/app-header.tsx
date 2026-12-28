'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TABS_APP, activeTab } from './app-tabs';
import { Brand } from './brand';

const STYLE_LINK = 'flex min-h-11 min-w-11 items-center px-1 text-[17px] text-plum no-underline';
const STYLE_CURRENT = 'font-bold shadow-[inset_0_-4px_0_var(--color-accent)]';
/** On a phone, these have their own header, with the way back. */
const OWN_HEADER = ['/chat', '/documents', '/money'];

/** Brand and settings on every screen; on wide ones, also the tabs, underlined in yellow. */
export function AppHeader() {
  const current = usePathname();
  const check = (href: string) => (activeTab(current, href) ? { 'aria-current': 'page' as const } : {});
  const ownHeader = OWN_HEADER.some((href) => activeTab(current, href));
  return (
    <header className={`${ownHeader ? 'hidden lg:flex' : 'flex'} items-center px-5 pt-1.5 bg-mist pb-0.5 lg:flex-wrap lg:gap-x-8 lg:gap-y-2 lg:bg-sky lg:px-8 lg:pt-5 lg:pb-0`}>
      <div className="mr-auto"><Brand /></div>
      <nav aria-label="Principal" className="hidden gap-6 lg:flex">
        {TABS_APP.map((tab) => (
          <Link key={tab.href} href={tab.href} {...check(tab.href)} className={`${STYLE_LINK} ${activeTab(current, tab.href) ? STYLE_CURRENT : ''}`}>
            {tab.label}
          </Link>
        ))}
      </nav>
      <Link href="/settings" {...check('/settings')} className={`${STYLE_LINK} justify-end lg:justify-center ${activeTab(current, '/settings') ? STYLE_CURRENT : 'text-muted'}`}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3A1D28" strokeWidth="2" strokeLinecap="round" className="lg:hidden">
          <path d="M4 8h9M19 8h1M4 16h1M11 16h9" /><circle cx="16" cy="8" r="2.5" /><circle cx="8" cy="16" r="2.5" />
        </svg>
        <span className="sr-only lg:not-sr-only">Ajustes</span>
      </Link>
    </header>
  );
}
