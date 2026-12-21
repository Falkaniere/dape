'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TABS_APP, activeTab } from './app-tabs';

/** Mobile tab bar (docs/screens): icon in a pill, yellow on the current tab. On wide screens the top header takes over. */
export function BottomNavigation() {
  const current = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-mist pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid h-[72px] max-w-xl grid-cols-4">
        {TABS_APP.map((tab) => {
          const active = activeTab(current, tab.href);
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                {...(active ? { 'aria-current': 'page' as const } : {})}
                className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-[3px] text-[13px] no-underline ${active ? 'font-bold text-plum' : 'text-muted'}`}
              >
                <span className={`flex rounded-[14px] px-3.5 py-[3px] ${active ? 'bg-accent' : ''}`}>{tab.icone}</span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
