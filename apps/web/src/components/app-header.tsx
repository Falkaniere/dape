'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { WIDE_TABS, activeTab, activeWideTab } from './app-tabs';
import { Brand } from './brand';
import { ChatDockToggle } from './chat/chat-dock';

const STYLE_LINK = 'flex min-h-11 min-w-11 items-center px-1 text-[17px] text-plum no-underline';
const STYLE_CURRENT = 'font-bold shadow-[inset_0_-4px_0_var(--color-accent)]';
/** On a phone, these have their own header, with the way back. */
const OWN_HEADER = ['/chat', '/documents', '/money'];

/** Brand and settings on every screen. On wide ones, a bar that stays at the top, with the tabs (docs/redesign/screens/12-now-desktop.png). */
export function AppHeader() {
  const current = usePathname();
  const check = (active: boolean) => (active ? { 'aria-current': 'page' as const } : {});
  const inSettings = activeTab(current, '/settings');
  const ownHeader = OWN_HEADER.some((href) => activeTab(current, href));
  return (
    <header className={`${ownHeader ? 'hidden lg:flex' : 'flex'} items-center bg-mist px-5 pt-1.5 pb-0.5 lg:sticky lg:top-0 lg:z-20 lg:h-16 lg:gap-x-9 lg:border-b lg:border-line lg:bg-white lg:px-8 lg:py-0`}>
      <Brand />
      <nav aria-label="Principal" className="hidden gap-6 lg:flex">
        {WIDE_TABS.map((tab) => (
          <Link key={tab.href} href={tab.href} data-tour={tab.tour ?? undefined} {...check(activeWideTab(current, tab.href))} className={`${STYLE_LINK} ${activeWideTab(current, tab.href) ? STYLE_CURRENT : ''}`}>
            {tab.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-3">
        {!inSettings && <ChatDockToggle />}
        <Link href="/settings" {...check(inSettings)} className={`${STYLE_LINK} justify-end lg:justify-center ${inSettings ? STYLE_CURRENT : ''}`}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#3A1D28" strokeWidth="2" strokeLinecap="round">
            <path d="M4 8h9M19 8h1M4 16h1M11 16h9" /><circle cx="16" cy="8" r="2.5" /><circle cx="8" cy="16" r="2.5" />
          </svg>
          <span className="sr-only">Ajustes</span>
        </Link>
      </div>
    </header>
  );
}
