import type { ReactNode } from 'react';
import { ShortStairs } from './short-stairs';

/** Frame of the sign-in screen (docs/screens, artboard "Entrar ou criar conta"): sky, stairs and plum panel. */
export function ScreenSignIn({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-sky text-plum">
      <div className="mx-auto w-full max-w-[390px] px-7 pt-15 font-heading text-[22px] font-bold">dápé</div>
      <ShortStairs />
      <div className="-mt-px flex flex-1 flex-col bg-plum text-white">
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col gap-4 px-6 pt-5 pb-7">
          {children}
          <p className="mt-auto pt-4 text-[15px] leading-[1.4] text-plum-soft">
            Só você vê seus números. Nem amigos nem família têm acesso à sua conta.
          </p>
        </div>
      </div>
    </main>
  );
}
