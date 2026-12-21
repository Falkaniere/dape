import type { ReactNode } from 'react';

export interface AppTab {
  href: string;
  label: string;
  icon: ReactNode;
}

const icon = (d: string) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
    <path d={d} />
  </svg>
);

/** The app's 4 tabs, in the order of the designed screens (docs/telas), with the design's stroke icons. */
export const APP_TABS: readonly AppTab[] = [
  { href: '/map', label: 'Mapa', icon: icon('M3 5h4v12h4v-4h4V9h6') },
  { href: '/chat', label: 'Conversa', icon: icon('M4 5h16v11H10l-5 4v-4H4z') },
  { href: '/accounts', label: 'Contas', icon: icon('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6') },
  { href: '/reserve', label: 'Reserva', icon: icon('M3 19h18M6 19v-5h12v5M9 14V9h6v5') },
];

/** The tab applies to its own route and to its subroutes. */
export function tabActive(pathCurrent: string, href: string): boolean {
  return pathCurrent === href || pathCurrent.startsWith(`${href}/`);
}
