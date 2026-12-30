'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { MissingData, ReferenceMonth } from '@dape/core';
import type { CompleteOutlook, Outlook } from '@/server/use-cases/get-outlook';
import type { MonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { shortBrl } from '../money';
import { MonthSettlementCard } from '../settlement/month-settlement-card';
import { MonthOutflows } from './month-outflows';
import { MonthStepper } from './month-stepper';
import { OutlookChart } from './outlook-chart';
import { OutlookTable } from './outlook-table';
import { OutlookWideTable } from './outlook-wide-table';
import { MISSING_LABEL, basisInWords, missingFromEstimate, outlookHeadline, scenarioInWords } from './wording';

function Missing({ missing, questions }: { missing: MissingData[]; questions: string[] }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-5 pt-3">
      <h1 className="m-0 font-heading text-[30px] leading-[1.15] font-bold text-balance">Faltam alguns dados para projetar o seu saldo</h1>
      <ul className="m-0 list-disc pl-5 text-base leading-[1.5]">{[...missing.map((m) => MISSING_LABEL[m]), ...questions].map((q) => <li key={q}>{q}</li>)}</ul>
      <Link href="/first-run" className="flex min-h-13 items-center justify-center rounded-xl bg-accent px-6 text-[17px] font-bold text-plum no-underline">Completar meus dados</Link>
    </div>
  );
}

function CompletePanel({ outlook }: { outlook: CompleteOutlook }) {
  const { steps, marks, atCeiling, estimate, reserve } = outlook;
  const [chosen, setChosen] = useState<ReferenceMonth | null>(null);
  const detail = useRef<HTMLElement>(null);
  const phoneDetail = useRef<HTMLElement>(null);
  // The lowest month is the one that matters; without a hole, the current one.
  const at = (month: ReferenceMonth | undefined) => steps.findIndex((s) => s.referenceMonth === month);
  const index = [at(chosen ?? undefined), at(marks.lowest?.referenceMonth), 0].find((i) => i >= 0) ?? 0;
  const select = (i: number) => setChosen(steps[i]?.referenceMonth ?? null);
  const step = steps[index];
  const headline = outlookHeadline(outlook);
  const label = `Saldo no fim de cada mês, em degraus. ${headline}. Os valores estão na tabela abaixo.`;
  const selectInTable = (i: number) => {
    select(i);
    // Under the columns of a computer the detail is out of sight; on a phone it opens under the finger.
    detail.current?.scrollIntoView({ block: 'nearest' });
    requestAnimationFrame(() => phoneDetail.current?.scrollIntoView({ block: 'nearest' }));
  };

  return (
    <>
      <div className="px-5 pt-3 pb-3">
        <h1 className="m-0 pb-1.5 font-heading text-[28px] leading-[1.15] font-bold lg:text-[42px]">{headline}</h1>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
          <p className="m-0 text-base leading-[1.35] text-muted">{basisInWords(outlook)}</p>
          {atCeiling !== null && <p className="m-0 hidden lg:flex items-center gap-2.5 text-base"><span aria-hidden="true" className="w-[22px] flex-none border-t-2 border-dashed border-installments" />{scenarioInWords(atCeiling)}</p>}
        </div>
        {missingFromEstimate(estimate).map((text) => <p key={text} className="m-0 mt-3 rounded-xl bg-white px-4 py-3 text-[15px] leading-[1.4]">{text}</p>)}
      </div>
      <div data-layout="phone" className="lg:hidden">
        <MonthStepper steps={steps} marks={marks} index={index} onChange={select} />
        <OutlookChart outlook={outlook} label={label} onSelect={setChosen} chosen={index} />
        <ul className="m-0 flex list-none flex-col gap-2 px-5 pt-3 pb-2 text-[15px] leading-[1.35]">
          <li className="flex items-center gap-2.5"><span aria-hidden="true" className="h-3 w-[22px] flex-none bg-plum" />{estimate.hasPace ? 'Se continuar assim' : 'Com o que já está anotado'}</li>
          {atCeiling !== null && <li className="flex items-center gap-2.5"><span aria-hidden="true" className="w-[22px] flex-none border-t-2 border-dashed border-installments" />{scenarioInWords(atCeiling)}</li>}
          <li className="flex items-center gap-2.5"><span aria-hidden="true" className="h-2.5 w-[22px] flex-none rounded-full border-[1.5px] border-plum bg-accent" />Mês escolhido</li>
        </ul>
        <div className="px-5"><OutlookTable steps={steps} marks={marks} index={index} onSelect={selectInTable} detail={phoneDetail} /></div>
      </div>
      <div data-layout="wide" className="hidden flex-col gap-4 px-5 lg:flex">
        <OutlookChart outlook={outlook} label={label} onSelect={setChosen} wide />
        <OutlookWideTable steps={steps} marks={marks} index={index} onSelect={selectInTable} />
      </div>
      <div className="flex flex-col gap-4 px-5 pt-4 pb-8 *:lg:max-w-xl">
        {step && <div data-layout="wide-detail" className="hidden lg:block"><MonthOutflows step={step} ref={detail} /></div>}
        {reserve !== null && <p className="m-0 text-[15px] text-muted">A reserva de {shortBrl(reserve)} não entra nesta projeção.</p>}
      </div>
    </>
  );
}

/** Projeção: when the money runs out and when it is back, the staircase, the 12 months and what makes up each one. */
export function OutlookPanel({ outlook, settlement, send = (...a) => fetch(...a) }: { outlook: Outlook; settlement: MonthSettlement | null; send?: typeof fetch }) {
  const router = useRouter();
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col lg:max-w-[1400px] lg:pt-6">
      <div className="px-5 pt-2 empty:hidden lg:max-w-xl">
        <MonthSettlementCard settlement={settlement?.needsAnswer ? settlement : null} send={send} onChange={() => router.refresh()} />
      </div>
      {outlook.type === 'complete' ? <CompletePanel outlook={outlook} /> : <Missing missing={outlook.missing} questions={outlook.questions} />}
    </div>
  );
}
