'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { cents, dailySpendingForDate, project, addMonths, referenceMonthOf } from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Projection, Snapshot } from '@dape/core';
import { Button } from '../button';
import { MonthAlerts } from './month-alerts';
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
  send?: typeof fetch;
}

/**
 * Map. The simulation (slider and modes) runs IN THE BROWSER with `@dape/core`, read-only: moving the
 * controls never writes. Only the "Guardar este ritmo" button writes (the preferences).
 */
export function MapPanel({ snapshot, today, initialDailySpending, initialStrategy, send = (...a) => fetch(...a) }: Props) {
  const [mode, setMode] = useState<MapMode>('spending');
  const [spending, setSpending] = useState<Cents>(initialDailySpending);
  const [target, setTarget] = useState<ReferenceMonth>(addMonths(referenceMonthOf(today), 6));
  const [strategy, setStrategy] = useState<SurplusStrategy>(initialStrategy);
  const [stored, setStored] = useState<string | null>(null);

  const { projection, spendingInDateMode, impossibleTarget } = useMemo(() => {
    const base = { surplusStrategy: strategy };
    if (mode === 'date') {
      const r = dailySpendingForDate(snapshot, today, target, base);
      const g = r.ok && r.value !== null ? r.value : cents(0);
      return { projection: project(snapshot, today, { ...base, dailySpending: g }), spendingInDateMode: r.ok ? r.value : null, impossibleTarget: r.ok && r.value === null };
    }
    return { projection: project(snapshot, today, { ...base, dailySpending: spending }) as Projection, spendingInDateMode: null, impossibleTarget: false };
  }, [snapshot, today, mode, spending, target, strategy]);

  const shownSpending = mode === 'date' ? (spendingInDateMode ?? cents(0)) : spending;

  async function store() {
    const r = await send('/api/map/preferences', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: crypto.randomUUID(), daily_spending_text: String(Math.round(shownSpending / 100)), surplus_strategy: strategy }),
    });
    setStored(r.ok ? 'Guardei esse ritmo.' : 'Não deu para guardar agora.');
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <OutputHeader projection={projection} />
        {impossibleTarget && <p role="alert">Nem sem gastar nada dá para sair até esse mês. Escolha um mês mais longe.</p>}
        {projection.type === 'complete' && <StepsChart steps={projection.steps} />}
        <ModeControl mode={mode} onChangeMode={setMode} target={target} onChangeTarget={setTarget} today={today} />
        <SpendingByDay amount={shownSpending} onChange={setSpending} disabled={mode === 'date'} />
        <SurplusChoice amount={strategy} onChange={setStrategy} />
        <Button type="button" onClick={() => void store()}>Guardar este ritmo</Button>
        {stored !== null && <p role="status">{stored}</p>}
        {projection.type === 'complete' && <MonthAlerts steps={projection.steps} />}
      </div>
      <aside className="flex flex-col gap-4">
        {projection.type === 'complete' && <MonthsTable steps={projection.steps} />}
        <Link href="/chat" className="hidden min-h-11 items-center font-bold underline lg:flex">Abrir a conversa</Link>
      </aside>
    </div>
  );
}
