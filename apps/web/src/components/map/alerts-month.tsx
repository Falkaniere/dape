import Link from 'next/link';
import { monthBySpelledOut } from '@dape/core';
import type { Step } from '@dape/core';

const Text: Record<string, (month: string) => string> = {
  cash_negative: (m) => `Em ${m} o caixa fica negativo, mesmo que a sua posição melhore. É o mês que não fecha.`,
  debt_grows: (m) => `Em ${m} uma dívida ainda cresce mais do que você paga.`,
  income_divergent: (m) => `Em ${m} a renda que chegou é diferente da que você contou.`,
};

/** Month alerts on a sky card over the plum panel (docs/telas/Mapa.dc.html), with the path to Chat. */
export function AlertsMonth({ steps }: { steps: readonly Step[] }) {
  const alerts = steps.slice(0, 24).flatMap((d) => d.alerts.map((a) => ({ key: `${d.period}-${a}`, text: (Text[a] ?? (() => a))(monthBySpelledOut(d.period)), type: a })));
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
