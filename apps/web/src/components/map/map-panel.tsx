'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { cents, dailySpendingForDate, project, addMonths, referenceMonthOf } from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Projection, Snapshot } from '@dape/core';
import type { ItemAPagar } from '@/server/use-cases/get-accounts-payable';
import type { MonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { MonthSettlementCard } from '../settlement/month-settlement-card';
import { MonthAlerts } from './month-alerts';
import { NextBill } from './next-bill';
import { OutputHeader } from './output-header';
import { ModeControl } from './mode-control';
import type { MapMode } from './mode-control';
import { SurplusChoice } from './surplus-choice';
import type { SurplusStrategy } from './surplus-choice';
import { SpendingByDay } from './spending-by-day';
import { StepsChart } from './steps-chart';
import { MonthsTable } from './months-table';

interface Props {
  snapshot: Snapshot;
  today: CivilDate;
  initialDailySpending: Cents;
  initialStrategy: SurplusStrategy;
  nextBill?: ItemAPagar | null;
  settlement?: MonthSettlement | null;
  send?: typeof fetch;
}

/**
 * Map. The simulation (slider and modes) runs IN THE BROWSER with `@dape/core`, read-only: moving the
 * controls never writes. Only "Guardar este ritmo" (the preferences) and the month settlement write.
 */
export function MapPanel({ snapshot, today, initialDailySpending, initialStrategy, nextBill = null, settlement = null, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<MapMode>('spending');
  const [spending, setSpending] = useState<Cents>(initialDailySpending);
  const [target, setTarget] = useState<ReferenceMonth>(addMonths(referenceMonthOf(today), 6));
  const [strategy, setStrategy] = useState<SurplusStrategy>(initialStrategy);
  const [stored, setStored] = useState<{ text: string; pace: string } | null>(null);

  const { projection, spendingInDateMode, impossibleTarget } = useMemo(() => {
    const base = { surplusStrategy: strategy };
    if (mode === 'date') {
      const r = dailySpendingForDate(snapshot, today, target, base);
      const g = r.ok && r.value !== null ? r.value : cents(0);
      return { projection: project(snapshot, today, { ...base, dailySpending: g }), spendingInDateMode: r.ok ? r.value : null, impossibleTarget: r.ok && r.value === null };
    }
    return { projection: project(snapshot, today, { ...base, dailySpending: spending }) as Projection, spendingInDateMode: null, impossibleTarget: false };
  }, [snapshot, today, mode, spending, target, strategy]);

  const canStore = mode === 'spending' || spendingInDateMode !== null;
  const shownSpending = mode === 'date' ? (spendingInDateMode ?? cents(0)) : spending;

  const currentPace = `${mode}:${shownSpending}:${strategy}`;

  async function store() {
    const r = await requestJson(send, '/api/map/preferences', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: crypto.randomUUID(), daily_spending_text: String(Math.round(shownSpending / 100)), surplus_strategy: strategy }),
    });
    setStored({ text: r.ok ? 'Guardei esse ritmo.' : (r.body.error?.message ?? 'Não deu para guardar agora.'), pace: currentPace });
  }

  const complete = projection.type === 'complete';

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(360px,460px)_1fr]">
      <div className="flex flex-col bg-sky">
        <div className="flex flex-col gap-3 px-6 pt-14 lg:pt-6">
          <OutputHeader projection={projection} />
        </div>
        {complete ? <StepsChart steps={projection.steps} exitMonth={projection.exitMonth} /> : <div className="h-6" />}
        <div className="-mt-px flex flex-1 flex-col gap-6 bg-plum px-6 pt-3 pb-8 text-white">
          <SpendingByDay value={shownSpending} onChange={setSpending} disabled={mode === 'date'} />
          {nextBill !== null && <NextBill bill={nextBill} />}
          {complete && <MonthAlerts steps={projection.steps} />}
          <ModeControl mode={mode} onChangeMode={setMode} target={target} onChangeTarget={setTarget} today={today} />
          <SurplusChoice value={strategy} onChange={setStrategy} />
          {impossibleTarget && <p id="impossible-target" role="alert" className="m-0 rounded-xl bg-white px-4 py-3 text-plum">Nem sem gastar nada dá para sair até esse mês. Escolha um mês mais longe.</p>}
          <Button type="button" className="h-[52px] text-lg" disabled={!canStore} aria-describedby={impossibleTarget ? 'impossible-target' : undefined} onClick={() => void store()}>Guardar este ritmo</Button>
          {stored?.pace === currentPace && <p role="status" className="text-plum-soft">{stored.text}</p>}
        </div>
      </div>
      <aside className="flex flex-col gap-4 bg-mist px-6 py-7 lg:px-8">
        <MonthSettlementCard settlement={settlement} send={send} onChange={() => router.refresh()} />
        {complete && (
          <>
            <h3 className="m-0 font-heading text-[22px] font-bold">Mês a mês</h3>
            <MonthsTable steps={projection.steps} />
          </>
        )}
        <Link href="/chat" className="hidden min-h-11 items-center self-start font-bold text-plum underline underline-offset-4 lg:flex">Abrir a conversa</Link>
      </aside>
    </div>
  );
}
