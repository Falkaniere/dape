'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/map', label: 'Mapa' },
  { href: '/chat', label: 'Conversa' },
  { href: '/accounts', label: 'Contas' },
  { href: '/reserve', label: 'Reserva' },
] as const;

export function BottomNavigation() {
  const current = usePathname();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 border-t border-black/10 bg-white">
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((tab) => {
          const active = current === tab.href || current.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                {...(active ? { 'aria-current': 'page' as const } : {})}
                className={`flex min-h-11 items-center justify-center py-3 text-sm ${active ? 'font-bold text-[var(--cor-texto)] underline decoration-[var(--cor-destaque)] decoration-4 underline-offset-8' : 'text-[var(--cor-texto-2)]'}`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
