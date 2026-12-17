'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ABAS = [
  { href: '/mapa', rotulo: 'Mapa' },
  { href: '/conversa', rotulo: 'Conversa' },
  { href: '/contas', rotulo: 'Contas' },
  { href: '/reserva', rotulo: 'Reserva' },
] as const;

export function NavegacaoInferior() {
  const atual = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 border-t border-black/10 bg-white">
      <ul className="mx-auto flex max-w-xl">
        {ABAS.map((aba) => {
          const ativa = atual === aba.href || atual.startsWith(`${aba.href}/`);
          return (
            <li key={aba.href} className="flex-1">
              <Link
                href={aba.href}
                {...(ativa ? { 'aria-current': 'page' as const } : {})}
                className={`flex min-h-11 items-center justify-center py-3 text-sm ${ativa ? 'font-bold text-[var(--cor-texto)] underline decoration-[var(--cor-destaque)] decoration-4 underline-offset-8' : 'text-[var(--cor-texto-2)]'}`}
              >
                {aba.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
