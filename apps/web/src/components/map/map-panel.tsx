'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { cents, spendingDailyForDate, project, addMonths, periodOf } from '@dape/core';
import type { Cents, Period, DateCivil, Projection, Snapshot } from '@dape/core';
import { Button } from '../button';
import { AlertsMonth } from './alerts-month';
import { ExitHeader } from './exit-header';
import { ControlMode } from './control-mode';
import type { MapMode } from './control-mode';
import { ChoiceSurplus } from './choice-surplus';
import type { SurplusStrategy } from './choice-surplus';
import { SpendingByDay } from './spending-by-day';
import { ChartSteps } from './chart-steps';
import { TableMonths } from './table-months';

interface Props {
  snapshot: Snapshot;
  today: DateCivil;
  spendingDailyInitial: Cents;
  strategyInitial: SurplusStrategy;
  send?: typeof fetch;
}

/**
 * Map. The simulation (slider and modes) runs IN THE BROWSER with `@dape/core`, read-only: moving the
 * controls never writes. Only the "Guardar este ritmo" button writes (the preferences).
 */
export function MapPanel({ snapshot, today, spendingDailyInitial, strategyInitial, send = (...a) => fetch(...a) }: Props) {
  const [mode, setMode] = useState<MapMode>('spending');
  const [spending, setSpending] = useState<Cents>(spendingDailyInitial);
  const [target, setTarget] = useState<Period>(addMonths(periodOf(today), 6));
  const [strategy, setStrategy] = useState<SurplusStrategy>(strategyInitial);
  const [saved, setSaved] = useState<string | null>(null);

  const { projection, spendingInModeDate, targetImpossible } = useMemo(() => {
    const base = { strategySurplus: strategy };
    if (mode === 'date') {
      const r = spendingDailyForDate(snapshot, today, target, base);
      const g = r.ok && r.value !== null ? r.value : cents(0);
      return { projection: project(snapshot, today, { ...base, spendingDaily: g }), spendingInModeDate: r.ok ? r.value : null, targetImpossible: r.ok && r.value === null };
    }
    return { projection: project(snapshot, today, { ...base, spendingDaily: spending }) as Projection, spendingInModeDate: null, targetImpossible: false };
  }, [snapshot, today, mode, spending, target, strategy]);

  const spendingShown = mode === 'date' ? (spendingInModeDate ?? cents(0)) : spending;

  async function save() {
    const r = await send('/api/map/preferences', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: crypto.randomUUID(), spending_daily_text: String(Math.round(spendingShown / 100)), strategy_surplus: strategy }),
    });
    setSaved(r.ok ? 'Guardei esse ritmo.' : 'Não deu para guardar agora.');
  }

  const complete = projection.type === 'complete';

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(360px,460px)_1fr]">
      <div className="flex flex-col bg-sky">
        <div className="flex flex-col gap-3 px-6 pt-14 lg:pt-6">
          <ExitHeader projection={projection} />
          {targetImpossible && <p role="alert" className="rounded-xl bg-white px-4 py-3">Nem sem gastar nada dá para sair até esse mês. Escolha um mês mais longe.</p>}
        </div>
        {complete ? <ChartSteps steps={projection.steps} exitMonth={projection.exitMonth} /> : <div className="h-6" />}
        <div className="-mt-px flex flex-1 flex-col gap-6 bg-plum px-6 pt-3 pb-8 text-white">
          <SpendingByDay value={spendingShown} toChange={setSpending} disabled={mode === 'date'} />
          {complete && <AlertsMonth steps={projection.steps} />}
          <ControlMode mode={mode} toChangeMode={setMode} target={target} toChangeTarget={setTarget} today={today} />
          <ChoiceSurplus value={strategy} toChange={setStrategy} />
          <Button type="button" className="h-[52px] text-lg" onClick={() => void save()}>Guardar este ritmo</Button>
          {saved !== null && <p role="status" className="text-plum-soft">{saved}</p>}
        </div>
      </div>
      <aside className="flex flex-col gap-4 bg-mist px-6 py-7 lg:px-8">
        {complete && (
          <>
            <h3 className="m-0 font-title text-[22px] font-bold">Mês a mês</h3>
            <TableMonths steps={projection.steps} />
          </>
        )}
        <Link href="/chat" className="hidden min-h-11 items-center self-start font-bold text-plum underline underline-offset-4 lg:flex">Abrir a conversa</Link>
      </aside>
    </div>
  );
}
