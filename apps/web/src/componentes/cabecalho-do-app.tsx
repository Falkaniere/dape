'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ABAS_DO_APP, abaAtiva } from './abas-do-app';

const ESTILO_LINK = 'flex min-h-11 items-center px-1 text-[17px] text-ameixa no-underline';
const ESTILO_ATIVO = 'font-bold shadow-[inset_0_-4px_0_var(--color-destaque)]';

/** Cabeçalho do computador (docs/telas, "No computador"): marca e abas sublinhadas em amarelo. No celular, só o atalho de Ajustes. */
export function CabecalhoDoApp() {
  const atual = usePathname();
  const marcar = (href: string) => (abaAtiva(atual, href) ? { 'aria-current': 'page' as const } : {});
  return (
    <header className="absolute top-3 right-5 z-10 lg:static lg:flex lg:flex-wrap lg:items-center lg:gap-x-8 lg:gap-y-2 lg:bg-ceu lg:px-8 lg:pt-5">
      <span className="mr-auto hidden font-titulo text-[22px] font-extrabold lg:inline">dápé</span>
      <nav aria-label="Principal" className="hidden gap-6 lg:flex">
        {ABAS_DO_APP.map((aba) => (
          <Link key={aba.href} href={aba.href} {...marcar(aba.href)} className={`${ESTILO_LINK} ${abaAtiva(atual, aba.href) ? ESTILO_ATIVO : ''}`}>
            {aba.rotulo}
          </Link>
        ))}
      </nav>
      <Link href="/ajustes" {...marcar('/ajustes')} className={`${ESTILO_LINK} ${abaAtiva(atual, '/ajustes') ? ESTILO_ATIVO : 'text-texto-2'}`}>
        Ajustes
      </Link>
    </header>
  );
}
