'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ABAS_DO_APP, abaAtiva } from './abas-do-app';

/** Barra de abas do celular (docs/telas): ícone numa pílula, amarela na aba atual. Em telas largas, o cabeçalho de cima assume. */
export function NavegacaoInferior() {
  const atual = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-linha bg-nevoa pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid h-[72px] max-w-xl grid-cols-4">
        {ABAS_DO_APP.map((aba) => {
          const ativa = abaAtiva(atual, aba.href);
          return (
            <li key={aba.href} className="flex">
              <Link
                href={aba.href}
                {...(ativa ? { 'aria-current': 'page' as const } : {})}
                className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-[3px] text-[13px] no-underline ${ativa ? 'font-bold text-ameixa' : 'text-texto-2'}`}
              >
                <span className={`flex rounded-[14px] px-3.5 py-[3px] ${ativa ? 'bg-destaque' : ''}`}>{aba.icone}</span>
                {aba.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
