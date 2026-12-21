import type { ReactNode } from 'react';

export interface AppTab {
  href: string;
  label: string;
  icone: ReactNode;
}

const icone = (d: string) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
    <path d={d} />
  </svg>
);

/** The app's 4 tabs, in the order of the designed screens (docs/screens), with the design's line icons. */
export const TABS_APP: readonly AppTab[] = [
  { href: '/map', label: 'Mapa', icone: icone('M3 5h4v12h4v-4h4V9h6') },
  { href: '/chat', label: 'Conversa', icone: icone('M4 5h16v11H10l-5 4v-4H4z') },
  { href: '/accounts', label: 'Contas', icone: icone('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6') },
  { href: '/reserve', label: 'Reserva', icone: icone('M3 19h18M6 19v-5h12v5M9 14V9h6v5') },
];

/** A tab matches its own route and its sub-routes. */
export function activeTab(currentPath: string, href: string): boolean {
  return currentPath === href || currentPath.startsWith(`${href}/`);
}
