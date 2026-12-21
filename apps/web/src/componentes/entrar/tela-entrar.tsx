import type { ReactNode } from 'react';

/** Moldura da tela Entrar (docs/telas, artboard "Entrar ou criar conta"): céu, escada e painel ameixa. */
export function TelaEntrar({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-ceu text-ameixa">
      <div className="mx-auto w-full max-w-[390px] px-7 pt-15 font-titulo text-[22px] font-bold">dápé</div>
      {/* Em telas largas, os blocos laterais continuam o chão (à esquerda) e o topo da escada (à direita). */}
      <div className="mt-3 flex items-end">
        <div className="h-[60px] flex-1 bg-ameixa" />
        <svg aria-hidden="true" viewBox="0 0 390 120" className="block h-auto w-full max-w-[390px] flex-none">
          <path d="M0 60 H30 V112 H75 V104 H120 V90 H165 V76 H210 V60 H255 V44 H300 V28 H345 V12 H390 V120 H0 Z" fill="#3A1D28" />
          <path d="M30 60H210" stroke="#3A1D28" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
          <circle cx="52" cy="103" r="9" fill="#FFC02E" />
        </svg>
        <div className="h-[108px] flex-1 bg-ameixa" />
      </div>
      <div className="-mt-px flex flex-1 flex-col bg-ameixa text-white">
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col gap-4 px-6 pt-5 pb-7">
          {children}
          <p className="mt-auto pt-4 text-[15px] leading-[1.4] text-ameixa-suave">
            Só você vê seus números. Nem amigos nem família têm acesso à sua conta.
          </p>
        </div>
      </div>
    </main>
  );
}
