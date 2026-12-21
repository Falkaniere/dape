'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { APP_TABS, tabActive } from './app-tabs';

const STYLE_LINK = 'flex min-h-11 items-center px-1 text-[17px] text-plum no-underline';
const STYLE_ACTIVE = 'font-bold shadow-[inset_0_-4px_0_var(--color-highlight)]';

/** Desktop header (docs/telas, "No computador"): brand and tabs underlined in yellow. On mobile, only the Settings shortcut. */
export function AppHeader() {
  const current = usePathname();
  const mark = (href: string) => (tabActive(current, href) ? { 'aria-current': 'page' as const } : {});
  return (
    <header className="absolute top-3 right-5 z-10 lg:static lg:flex lg:flex-wrap lg:items-center lg:gap-x-8 lg:gap-y-2 lg:bg-sky lg:px-8 lg:pt-5">
      <span className="mr-auto hidden font-title text-[22px] font-extrabold lg:inline">dápé</span>
      <nav aria-label="Principal" className="hidden gap-6 lg:flex">
        {APP_TABS.map((tab) => (
          <Link key={tab.href} href={tab.href} {...mark(tab.href)} className={`${STYLE_LINK} ${tabActive(current, tab.href) ? STYLE_ACTIVE : ''}`}>
            {tab.label}
          </Link>
        ))}
      </nav>
      <Link href="/settings" {...mark('/settings')} className={`${STYLE_LINK} ${tabActive(current, '/settings') ? STYLE_ACTIVE : 'text-text-2'}`}>
        Ajustes
      </Link>
    </header>
  );
}
