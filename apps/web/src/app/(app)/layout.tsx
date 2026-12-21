import type { ReactNode } from 'react';
import { CabecalhoDoApp } from '@/componentes/cabecalho-do-app';
import { NavegacaoInferior } from '@/componentes/navegacao-inferior';

/**
 * Cada tela pinta o próprio fundo (céu, névoa ou ameixa) e reserva, no celular, os 72px da barra de abas fixa
 * (`pb-[72px] lg:pb-0` no `main`), para o espaço ganhar a cor da tela.
 */
export default function LayoutDoApp({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <CabecalhoDoApp />
      {children}
      <NavegacaoInferior />
    </div>
  );
}
