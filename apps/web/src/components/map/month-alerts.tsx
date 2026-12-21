import { monthInWords } from '@dape/core';
import type { Step } from '@dape/core';

const TEXTS: Record<string, (month: string) => string> = {
  negative_cash: (m) => `Em ${m} o caixa fica negativo, mesmo que a sua posição melhore. É o mês que não fecha.`,
  grows_debt: (m) => `Em ${m} uma dívida ainda cresce mais do que você paga.`,
  divergent_income: (m) => `Em ${m} a renda que chegou é diferente da que você contou.`,
};

export function MonthAlerts({ steps }: { steps: readonly Step[] }) {
  const alerts = steps.slice(0, 24).flatMap((d) => d.alerts.map((a) => ({ key: `${d.referenceMonth}-${a}`, text: (TEXTS[a] ?? (() => a))(monthInWords(d.referenceMonth)), type: a })));
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Alertas dos meses" className="flex flex-col gap-2">
      {alerts.map((a) => <p key={a.key} role="alert" data-alert={a.type} className="rounded-2xl bg-white p-3 shadow-sm">{a.text}</p>)}
    </section>
  );
}
