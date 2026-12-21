'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { APP_TABS, tabActive } from './app-tabs';

/** Mobile tab bar (docs/telas): icon in a pill, yellow on the current tab. On wide screens, the top header takes over. */
export function NavigationBottom() {
  const current = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-mist pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid h-[72px] max-w-xl grid-cols-4">
        {APP_TABS.map((tab) => {
          const active = tabActive(current, tab.href);
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                {...(active ? { 'aria-current': 'page' as const } : {})}
                className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-[3px] text-[13px] no-underline ${active ? 'font-bold text-plum' : 'text-text-2'}`}
              >
                <span className={`flex rounded-[14px] px-3.5 py-[3px] ${active ? 'bg-highlight' : ''}`}>{tab.icon}</span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
