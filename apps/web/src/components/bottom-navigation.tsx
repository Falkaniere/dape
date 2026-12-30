'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CHAT_HREF, TABS_APP, activeTab } from './app-tabs';
import type { AppTab } from './app-tabs';

const CURRENT_LABEL = 'font-bold text-plum shadow-[inset_0_-3px_0_var(--color-accent)]';

function TabIcon({ tab }: { tab: AppTab }) {
  if (tab.href !== CHAT_HREF) return <span className="flex h-7 items-center">{tab.icon}</span>;
  return <span className="-mt-[22px] flex size-11 items-center justify-center rounded-full bg-plum text-accent">{tab.icon}</span>;
}

/** Mobile tab bar (docs/redesign/screens): the current tab is bold and underlined in yellow; the chat is a raised circle. */
export function BottomNavigation() {
  const current = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid h-[72px] max-w-xl grid-cols-5">
        {TABS_APP.map((tab) => {
          const active = activeTab(current, tab.href);
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                data-tour={tab.tour ?? undefined}
                {...(active ? { 'aria-current': 'page' as const } : {})}
                className={`flex min-h-11 flex-1 flex-col items-center justify-end gap-0.5 pb-3 text-[13px] no-underline ${active || tab.href === CHAT_HREF ? 'text-plum' : 'text-muted'}`}
              >
                <TabIcon tab={tab} />
                <span className={`${active ? CURRENT_LABEL : ''}`}>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
