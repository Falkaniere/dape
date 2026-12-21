import Link from 'next/link';
import { monthInWords } from '@dape/core';
import type { Step } from '@dape/core';
import { alertPeriods, periodInWords } from './alert-periods';
import type { AlertPeriod } from './alert-periods';

const TEXTS: Record<string, (period: string, several: boolean) => string> = {
  negative_cash: (p, several) => `${p} o caixa fica negativo, mesmo que a sua posição melhore. ${several ? 'São os meses que não fecham.' : 'É o mês que não fecha.'}`,
  grows_debt: (p) => `${p} uma dívida ainda cresce mais do que você paga.`,
  divergent_income: (p) => `${p} a renda que chegou é diferente da que você contou.`,
};

function PeriodAlert({ type, months }: AlertPeriod) {
  const several = months.length > 1;
  const text = TEXTS[type]?.(periodInWords(months), several) ?? type;
  return (
    <div>
      <p role="alert" data-alert={type} className="m-0 text-base leading-[1.35]">{text}</p>
      {several && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] underline underline-offset-4">Ver os {months.length} meses</summary>
          <ul className="m-0 columns-2 list-none p-0 pb-1 text-[15px] leading-[1.6]">{months.map((m) => <li key={m}>{monthInWords(m)}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

/** Month alerts on a sky card over the plum panel (docs/screens/map.dc.html): one sentence per type, with the path to Chat. */
export function MonthAlerts({ steps }: { steps: readonly Step[] }) {
  const periods = alertPeriods(steps.slice(0, 24));
  if (periods.length === 0) return null;
  return (
    <section aria-label="Alertas dos meses" className="flex flex-col gap-2.5 rounded-[14px] bg-sky px-4 py-3.5 text-plum">
      {periods.map((p) => <PeriodAlert key={p.type} {...p} />)}
      <Link href="/chat" className="flex h-11 items-center justify-center rounded-[10px] bg-plum text-base font-bold text-white no-underline">
        Ver como resolver
      </Link>
    </section>
  );
}
