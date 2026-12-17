import type { ReactNode } from 'react';
import { NavegacaoInferior } from '@/componentes/navegacao-inferior';

export default function LayoutDoApp({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-xl pb-20">
      {children}
      <NavegacaoInferior />
    </div>
  );
}
