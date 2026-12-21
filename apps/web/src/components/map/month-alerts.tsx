import Link from 'next/link';
import { monthInWords } from '@dape/core';
import type { Step } from '@dape/core';

const TEXTS: Record<string, (month: string) => string> = {
  negative_cash: (m) => `Em ${m} o caixa fica negativo, mesmo que a sua posição melhore. É o mês que não fecha.`,
  grows_debt: (m) => `Em ${m} uma dívida ainda cresce mais do que você paga.`,
  divergent_income: (m) => `Em ${m} a renda que chegou é diferente da que você contou.`,
};

/** Month alerts on a sky card over the plum panel (docs/screens/map.dc.html), with the path to Chat. */
export function MonthAlerts({ steps }: { steps: readonly Step[] }) {
  const alerts = steps.slice(0, 24).flatMap((d) => d.alerts.map((a) => ({ key: `${d.referenceMonth}-${a}`, text: (TEXTS[a] ?? (() => a))(monthInWords(d.referenceMonth)), type: a })));
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Alertas dos meses" className="flex flex-col gap-2.5 rounded-[14px] bg-sky px-4 py-3.5 text-plum">
      {alerts.map((a) => <p key={a.key} role="alert" data-alert={a.type} className="text-base leading-[1.35]">{a.text}</p>)}
      <Link href="/chat" className="flex h-11 items-center justify-center rounded-[10px] bg-plum text-base font-bold text-white no-underline">
        Ver como resolver
      </Link>
    </section>
  );
}
