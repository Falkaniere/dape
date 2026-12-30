'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { FirstRun, RecordedItem } from '@/server/use-cases/first-run/get-first-run';
import { FIRST_RUN_STEPS } from '@/server/use-cases/first-run/steps';
import type { FirstRunStep, Origin } from '@/server/use-cases/first-run/steps';
import { BackIcon } from '../back-icon';
import { joined } from '../joined';
import { BUTTON_CONTORNO } from '../styles';
import { TOUR_HREF } from '../tour/steps';
import { BillsStep } from './bills-step';
import { CardStep } from './card-step';
import { IncomeStep } from './income-step';
import { RecordedList } from './recorded-list';
import { SavingsStep } from './savings-step';
import { StepProgress } from './step-progress';

const TEXTS: Record<FirstRunStep, { title: string; text: string }> = {
  incomes: { title: 'Quanto entra?', text: 'Conte o que você recebe e em que dia. Se tiver mais de uma renda, salve uma de cada vez.' },
  card: { title: 'Seu cartão de crédito', text: 'Com o fechamento e o vencimento, dá para saber em qual fatura cada compra cai e com qual salário ela é paga.' },
  bills: { title: 'Quais são as contas fixas?', text: 'Aluguel, luz, internet, escola: o que vence todo mês ou todo ano.' },
  savings: { title: 'Quanto você tem hoje?', text: 'As contas partem do saldo de hoje. Vale também se estiver no vermelho.' },
};
/** What the way forward says while the step is empty. The card step has its own way forward. */
const SKIP: Partial<Record<FirstRunStep, string>> = { incomes: 'Continuar sem renda', bills: 'Não tenho contas fixas' };

const ARROW = 'flex size-11 flex-none items-center justify-center border-0 bg-transparent p-0 text-plum';

interface Props {
  data: FirstRun;
  today: string;
  /** The screen that opened this single step, to correct one thing. */
  from?: Origin | null;
  send?: typeof fetch;
}

function recordedIn(step: FirstRunStep, { incomes, cards, bills, debts }: FirstRun): RecordedItem[] {
  return { incomes, card: cards, bills: [...bills, ...debts], savings: [] }[step];
}

/** Agora, or what is still missing to get there. */
function Finish({ withoutBalance }: { withoutBalance: string[] }) {
  if (withoutBalance.length === 0) {
    return <Link href={TOUR_HREF} className="mt-auto flex min-h-13 items-center justify-center rounded-xl bg-accent text-[17px] font-bold text-plum no-underline">Ver como estou agora</Link>;
  }
  return (
    <>
      <p className="m-0 text-[15px] leading-[1.4]">Falta informar o saldo de {joined(withoutBalance)}.</p>
      <Link href="/now" className="flex min-h-11 items-center self-center text-base text-plum underline underline-offset-[3px]">Terminar depois</Link>
    </>
  );
}

/** Guided first run: each step saves right away and the page data is reloaded, so leaving halfway loses nothing. */
export function FirstRunWizard({ data, today, from = null, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<FirstRunStep>(data.initialStep);
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    title.current?.focus();
  }, [step]);

  const update = () => router.refresh();
  const { accounts } = data;
  const position = FIRST_RUN_STEPS.indexOf(step);
  const back = from ?? { href: '/accounts', label: 'Terminar depois' };
  const previous = from === null ? FIRST_RUN_STEPS[position - 1] : undefined;
  const next = from === null ? FIRST_RUN_STEPS[position + 1] : undefined;
  const recorded = recordedIn(step, data);
  const forward = recorded.length > 0 ? 'Continuar' : SKIP[step];

  return (
    <main className="flex min-h-dvh flex-col bg-mist text-plum">
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-5 px-5 pt-2 pb-8 lg:pt-6">
        <header className="flex flex-col gap-3.5">
          <div className="-ml-3 flex items-center gap-1">
            {previous === undefined
              ? <Link href={back.href} aria-label={back.label} className={ARROW}><BackIcon /></Link>
              : <button type="button" aria-label="Voltar para o passo anterior" className={ARROW} onClick={() => setStep(previous)}><BackIcon /></button>}
            <h1 className="m-0 font-heading text-xl font-bold">{from === null ? 'Montando seu dápé' : 'Seus dados'}</h1>
          </div>
          {from === null && <StepProgress current={step} />}
        </header>
        <div className="flex flex-col gap-3">
          <h2 ref={title} tabIndex={-1} className="m-0 font-heading text-[28px] leading-[1.1] font-bold outline-none">{TEXTS[step].title}</h2>
          <p className="m-0 text-base leading-[1.45]">{TEXTS[step].text}</p>
        </div>
        <RecordedList key={`list-${step}`} items={recorded} onChange={update} send={send} />
        {step === 'incomes' && <IncomeStep accounts={accounts} onChange={update} send={send} />}
        {step === 'card' && <CardStep accounts={accounts} hasCard={data.cards.length > 0} onNext={() => setStep('bills')} onChange={update} send={send} />}
        {step === 'bills' && <BillsStep accounts={accounts} today={today} debtsOpen={from !== null} onChange={update} send={send} />}
        {step === 'savings' && <SavingsStep accounts={accounts} settlement={data.settlement} onChange={update} send={send} />}
        {next !== undefined && forward !== undefined && accounts.length > 0 && (
          <button type="button" className={`${BUTTON_CONTORNO} min-h-13 font-bold`} onClick={() => setStep(next)}>{forward}</button>
        )}
        {from !== null && <Link href={from.href} className={`${BUTTON_CONTORNO} min-h-13 font-bold`}>{from.label}</Link>}
        {from === null && next === undefined && <Finish withoutBalance={accounts.filter((a) => a.balance === null).map((a) => a.name)} />}
      </div>
    </main>
  );
}
