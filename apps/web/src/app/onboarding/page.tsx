import Link from 'next/link';

/** Onboarding (docs/screens/onboarding.dc.html): sky, the stairs out of the hole and the plum panel with the invitation. */
export default function Page() {
  return (
    <main className="flex min-h-dvh flex-col bg-sky text-plum">
      <p className="mx-auto w-full max-w-[390px] px-7 pt-15 font-heading text-[22px] font-bold">dápé</p>
      {/* Em telas largas, os blocos laterais continuam o chão (à esquerda) e o topo da escada (à direita). */}
      <div className="mt-6 flex items-end">
        <div className="h-[230px] flex-1 bg-plum" />
        <svg
          role="img" aria-label="Um buraco com uma escada que sobe até passar do nível do chão" viewBox="0 0 390 400"
          className="block h-auto w-full max-w-[390px] flex-none"
        >
          <path d="M0 170 H30 V376.4 H75 V366.8 H120 V314 H165 V261.2 H210 V208.4 H255 V155.6 H300 V102.8 H345 V50 H390 V400 H0 Z" fill="#3A1D28" />
          <path d="M30 170H255" stroke="#3A1D28" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
          <circle cx="52" cy="365.4" r="11" fill="#FFC02E" />
        </svg>
        <div className="h-[350px] flex-1 bg-plum" />
      </div>
      <div className="-mt-0.5 flex flex-1 flex-col bg-plum text-white">
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-end gap-3 px-7 pb-9">
          <h1 className="m-0 font-heading text-[40px] leading-[1.04] font-extrabold tracking-[-0.01em]">Saia do buraco um mês de cada vez</h1>
          <p className="text-[17px] leading-[1.4] text-plum-soft">Conte o que entra, o que sai e o que você deve. O app desenha o caminho de volta.</p>
          <Link
            href="/sign-in"
            className="mt-2.5 flex min-h-11 items-center justify-center rounded-xl bg-accent px-6.5 py-4 text-lg font-bold text-plum no-underline"
          >
            Montar meu mapa
          </Link>
          <Link href="/sign-in?mode=returning" className="flex min-h-11 items-center self-center text-base text-white underline underline-offset-[3px]">Já tenho conta</Link>
        </div>
      </div>
    </main>
  );
}
