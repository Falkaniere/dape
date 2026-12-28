'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { FirstRun } from '@/server/use-cases/first-run/get-first-run';
import { FIRST_RUN_STEPS } from '@/server/use-cases/first-run/steps';
import type { FirstRunStep } from '@/server/use-cases/first-run/steps';
import { RegistryForm } from '../accounts/registry-form';
import { BUTTON_CONTORNO } from '../styles';
import { DebtsStep } from './debts-step';
import { IncomeStep } from './income-step';
import { RecordedList } from './recorded-list';
import { SavingsStep } from './savings-step';
import { StepProgress } from './step-progress';

const TEXTS: Record<FirstRunStep, { title: string; text: string; skip: string }> = {
  incomes: { title: 'Quanto entra?', text: 'Conte o que você recebe. Se tiver mais de uma renda, salve uma de cada vez.', skip: 'Continuar sem renda' },
  debts: { title: 'O que você deve?', text: 'Uma dívida de cada vez, do jeito que ela está hoje.', skip: 'Não tenho dívidas' },
  bills: { title: 'Quais são as contas fixas?', text: 'Aluguel, luz, internet, escola: o que vence todo mês ou todo ano.', skip: 'Não tenho contas fixas' },
  savings: { title: 'Quanto você tem hoje?', text: 'O mapa começa do saldo de hoje. Vale também se estiver no vermelho.', skip: '' },
};

interface Props {
  data: FirstRun;
  today: string;
  send?: typeof fetch;
}

/** Guided first run: each step saves right away and the page data is reloaded, so leaving halfway loses nothing. */
export function FirstRunWizard({ data, today, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<FirstRunStep>(data.initialStep);
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    title.current?.focus();
  }, [step]);

  const update = () => router.refresh();
  const withoutAccount = data.accounts.length === 0;
  const texts = TEXTS[step];
  const recorded = step === 'savings' ? [] : data[step];
  const next = FIRST_RUN_STEPS[FIRST_RUN_STEPS.indexOf(step) + 1];
  const withoutBalance = data.accounts.filter((c) => c.balance === null);

  return (
    <main className="flex min-h-dvh flex-col bg-sky text-plum">
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-5 px-6 pt-14 pb-8">
        <header className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="m-0 font-heading text-[22px] font-bold">Montando seu mapa</h1>
            <Link href="/accounts" className="flex min-h-11 flex-none items-center text-[15px] text-plum underline underline-offset-4">Terminar depois</Link>
          </div>
          <StepProgress current={step} locked={withoutAccount} onSelect={setStep} />
        </header>
        <div className="flex flex-col gap-1.5">
          <h2 ref={title} tabIndex={-1} className="m-0 font-heading text-[28px] leading-[1.1] font-extrabold outline-none">{texts.title}</h2>
          <p className="m-0 text-base leading-[1.4]">{texts.text}</p>
        </div>
        <RecordedList key={`list-${step}`} items={recorded} onChange={update} send={send} />
        {step === 'incomes' && <IncomeStep accounts={data.accounts} onChange={update} send={send} />}
        {step === 'debts' && <DebtsStep accounts={data.accounts} today={today} onChange={update} send={send} />}
        {step === 'bills' && <RegistryForm type="bills" onChange={update} send={send} />}
        {step === 'savings' && <SavingsStep accounts={data.accounts} settlement={data.settlement} onChange={update} send={send} />}
        {next !== undefined && !withoutAccount && (
          <button type="button" className={`${BUTTON_CONTORNO} h-12 font-bold`} onClick={() => setStep(next)}>{recorded.length > 0 ? 'Continuar' : texts.skip}</button>
        )}
        {next === undefined && (withoutBalance.length > 0
          ? <p className="m-0 text-[15px] leading-[1.4]">Falta o saldo de {withoutBalance.map((c) => c.name).join(', ')} para desenhar o mapa.</p>
          : <Link href="/now" className="flex h-[52px] items-center justify-center rounded-xl bg-accent text-lg font-bold text-plum no-underline">Ver como estou agora</Link>)}
      </div>
    </main>
  );
}
