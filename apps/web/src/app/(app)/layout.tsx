import Link from 'next/link';
import type { ReactNode } from 'react';
import { NavegacaoInferior } from '@/componentes/navegacao-inferior';

export default function LayoutDoApp({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-xl pb-20">
      <header className="flex justify-end px-6 pt-4">
        <Link href="/ajustes" className="inline-flex min-h-11 items-center text-sm text-[var(--cor-texto-2)] underline">Ajustes</Link>
      </header>
      {children}
      <NavegacaoInferior />
    </div>
  );
}
