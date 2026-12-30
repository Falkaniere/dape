import type { ReactNode } from 'react';
import type { TourTarget } from './tour/steps';

export interface AppTab {
  href: string;
  /** Where the tour finds it, in either navigation. */
  tour: TourTarget | null;
  label: string;
  icon: ReactNode;
}

/** The chat stands out in the bar: it is where anything can be recorded or asked. */
export const CHAT_HREF = '/chat';

const icon = (d: string) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
    <path d={d} />
  </svg>
);

/** The app's tabs, in the order of docs/redesign/screens, with the design's line icons. */
export const TABS_APP: readonly AppTab[] = [
  { href: '/now', tour: null, label: 'Agora', icon: icon('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3 2') },
  { href: '/spending', tour: 'spending', label: 'Gastos', icon: icon('M4 6h16M4 12h11M4 18h7') },
  { href: CHAT_HREF, tour: 'chat', label: 'Conversa', icon: icon('M4 5h16v11H10l-5 4v-4H4z') },
  { href: '/outlook', tour: 'outlook', label: 'Projeção', icon: icon('M3 19h4v-4h4v-4h4V7h6') },
  { href: '/accounts', tour: 'accounts', label: 'Contas', icon: icon('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6') },
];

/** Screens opened from a tab, outside its own route. */
const OPENED_FROM: Readonly<Record<string, readonly string[]>> = { '/now': ['/money'], [CHAT_HREF]: ['/documents'] };

const isUnder = (path: string, href: string): boolean => path === href || path.startsWith(`${href}/`);

/** A tab matches its own route, its sub-routes and the screens opened from it. */
export function activeTab(currentPath: string, href: string): boolean {
  return [href, ...(OPENED_FROM[href] ?? [])].some((own) => isUnder(currentPath, own));
}

/** On a wide screen the Conversa has no tab: it is beside Agora. */
export const WIDE_TABS: readonly AppTab[] = TABS_APP.filter((tab) => tab.href !== CHAT_HREF);

/** The chat's own page, and what opens from it, belong to Agora there. */
export function activeWideTab(currentPath: string, href: string): boolean {
  return activeTab(currentPath, href) || (href === '/now' && activeTab(currentPath, CHAT_HREF));
}
