'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CategoryOption } from '@/categories';
import type { Now } from '@/server/use-cases/get-now';
import type { MonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { RegistryForm } from '../accounts/registry-form';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { Button } from '../button';
import { MonthSettlementCard } from '../settlement/month-settlement-card';
import { Sheet } from '../sheet';
import { isTouring, tourSteps } from '../tour/steps';
import { Tour } from '../tour/tour';
import { AboveCeiling } from './above-ceiling';
import { BalanceAndDue } from './balance-and-due';
import { CeilingDetail } from './ceiling-detail';
import { PlusIcon } from './icons';
import { MissingData } from './missing-data';
import { MonthEnd } from './month-end';
import { MonthShortfall } from './month-shortfall';
import { StatementDates } from './statement-dates';
import { WithinCeiling } from './within-ceiling';

interface Props {
  now: Now;
  settlement: MonthSettlement | null;
  paymentMethods: PaymentMethodOption[];
  categories: CategoryOption[];
  send?: typeof fetch;
}

function IncompleteData({ questions }: { questions: string[] }) {
  return (
    <div className="flex flex-col gap-3 px-5 pt-3">
      <h2 data-tour="number" className="m-0 font-heading text-[30px] leading-[1.15] font-bold text-balance">Faltam alguns dados para saber quanto cabe</h2>
      <ul className="m-0 list-disc pl-5 text-base leading-[1.5]">{questions.map((q) => <li key={q}>{q}</li>)}</ul>
      <Link href="/first-run" className="flex min-h-13 items-center justify-center rounded-xl bg-accent px-6 text-[17px] font-bold text-plum no-underline">Completar meus dados</Link>
    </div>
  );
}

/** Agora: one number at the top, what explains it, and the button to record an expense. */
export function NowPanel({ now: { highlight, balance, nextDue }, settlement, paymentMethods, categories, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [sheet, setSheet] = useState<'expense' | 'card' | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [touring, setTouring] = useState(false);
  // Read from the address, not from the server: going back to a page kept by the browser must not repeat the tour.
  useEffect(() => setTouring(isTouring(window.location.search)), []);
  const update = () => router.refresh();
  const cards = paymentMethods.filter((m) => m.type === 'card');
  const [onlyCard] = cards.length === 1 ? cards : [];
  const isStatement = highlight.type === 'statement';
  const answered = isStatement || highlight.type === 'month_end';

  function endTour() {
    setTouring(false);
    panel.current?.focus(); // the button that had it is gone
    window.history.replaceState(null, '', '/now');
    router.replace('/now');
  }

  return (
    <div ref={panel} tabIndex={-1} className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3.5 outline-none lg:pt-6 xl:grid xl:max-w-[1080px] xl:grid-cols-2 xl:content-start xl:gap-x-4 xl:px-7 xl:pt-10">
      {isStatement && (highlight.left < 0 ? <AboveCeiling highlight={highlight} /> : <WithinCeiling highlight={highlight} />)}
      {highlight.type === 'month_end' && <MonthEnd highlight={highlight} onAddCard={() => setSheet('card')} />}
      {highlight.type === 'missing' && <MissingData highlight={highlight} onAddCard={() => setSheet('card')} />}
      {highlight.type === 'incomplete' && <IncompleteData questions={highlight.questions} />}
      {/* On a phone everything is one column, so the button can stay in sight over all of it. */}
      <div data-group="context" className="contents xl:flex xl:flex-col xl:gap-3.5">
        <div className="flex flex-col gap-3 px-5 pb-3">
          {/* On a phone it follows the number; on a computer it opens the second column. */}
          {isStatement && <CeilingDetail highlight={highlight} />}
          {isStatement && <MonthShortfall highlight={highlight} />}
          <MonthSettlementCard settlement={settlement?.needsAnswer ? settlement : null} send={send} onChange={update} />
          {isStatement && <StatementDates highlight={highlight} />}
          {highlight.type !== 'missing' && <BalanceAndDue balance={balance} nextDue={nextDue} />}
        </div>
        {answered && (
          <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] mt-auto bg-mist px-5 pt-2 pb-2.5 lg:bottom-0 xl:static xl:mt-0">
            <Button data-tour="record" className="flex h-[52px] w-full items-center justify-center gap-2.5 text-[17px]" onClick={() => setSheet('expense')}><PlusIcon />Lançar gasto</Button>
          </div>
        )}
      </div>
      {touring && <Tour steps={tourSteps(highlight.type)} onEnd={endTour} />}
      {sheet === 'expense' && (
        <Sheet label="Lançar gasto" onDismiss={() => setSheet(null)} closeInContent>
          <TransactionForm
            paymentMethods={paymentMethods} categories={categories} onChange={update} send={send} title="Lançar gasto" onClose={() => setSheet(null)}
            initial={{ type: 'expense', ...(onlyCard && { paymentMethodId: onlyCard.id }) }}
            {...(isStatement && { openStatementDueAt: Object.fromEntries(highlight.statements.map((x) => [x.cardId, x.dueAt])) })}
          />
        </Sheet>
      )}
      {sheet === 'card' && !isStatement && (
        <Sheet label="Adicionar cartão" onDismiss={() => setSheet(null)}>
          <RegistryForm type="cards" accounts={paymentMethods.filter((m) => m.type === 'account')} onChange={update} send={send} />
        </Sheet>
      )}
    </div>
  );
}
