import type { ReactNode } from 'react';

export interface AbaDoApp {
  href: string;
  rotulo: string;
  icone: ReactNode;
}

const icone = (d: string) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
    <path d={d} />
  </svg>
);

/** As 4 abas do app, na ordem das telas desenhadas (docs/telas), com os ícones de traço do design. */
export const ABAS_DO_APP: readonly AbaDoApp[] = [
  { href: '/mapa', rotulo: 'Mapa', icone: icone('M3 5h4v12h4v-4h4V9h6') },
  { href: '/conversa', rotulo: 'Conversa', icone: icone('M4 5h16v11H10l-5 4v-4H4z') },
  { href: '/contas', rotulo: 'Contas', icone: icone('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6') },
  { href: '/reserva', rotulo: 'Reserva', icone: icone('M3 19h18M6 19v-5h12v5M9 14V9h6v5') },
];

/** A aba vale para a própria rota e para as subrotas dela. */
export function abaAtiva(caminhoAtual: string, href: string): boolean {
  return caminhoAtual === href || caminhoAtual.startsWith(`${href}/`);
}
