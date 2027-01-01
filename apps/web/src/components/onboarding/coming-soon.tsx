import Link from 'next/link';
import { ShortStairs } from '../sign-in/short-stairs';
import { WaitlistForm } from './waitlist-form';

/** The first screen while accounts are only created by invitation. The short stairs keep the form in sight on a phone. */
export function ComingSoon() {
  return (
    <main className="flex min-h-dvh flex-col bg-sky text-plum">
      <p className="mx-auto w-full max-w-[390px] px-7 pt-10 font-heading text-[22px] font-bold">dápé</p>
      <ShortStairs />
      <div className="-mt-px flex flex-1 flex-col bg-plum text-white">
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col gap-3 px-7 pt-5 pb-9">
          <h1 className="m-0 font-heading text-[34px] leading-[1.06] font-extrabold tracking-[-0.01em]">Em breve, o seu caminho para sair do buraco</h1>
          <p className="text-[17px] leading-[1.4] text-plum-soft">
            O dápé mostra quanto ainda cabe na fatura e em que mês você volta ao positivo. Estamos abrindo aos poucos: deixe seu <span className="whitespace-nowrap">e-mail</span> e avisamos quando for a sua vez.
          </p>
          <WaitlistForm />
          <Link href="/sign-in" className="flex min-h-11 items-center self-center text-base text-white underline underline-offset-[3px]">Já tenho conta ou convite</Link>
        </div>
      </div>
    </main>
  );
}
