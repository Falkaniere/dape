import { mesPorExtenso } from '@dape/core';
import type { Degrau } from '@dape/core';

const TEXTOS: Record<string, (mes: string) => string> = {
  caixa_negativo: (m) => `Em ${m} o caixa fica negativo, mesmo que a sua posição melhore. É o mês que não fecha.`,
  divida_cresce: (m) => `Em ${m} uma dívida ainda cresce mais do que você paga.`,
  renda_divergente: (m) => `Em ${m} a renda que chegou é diferente da que você contou.`,
};

export function AlertasMes({ degraus }: { degraus: readonly Degrau[] }) {
  const alertas = degraus.slice(0, 24).flatMap((d) => d.alertas.map((a) => ({ chave: `${d.competencia}-${a}`, texto: (TEXTOS[a] ?? (() => a))(mesPorExtenso(d.competencia)), tipo: a })));
  if (alertas.length === 0) return null;
  return (
    <section aria-label="Alertas dos meses" className="flex flex-col gap-2">
      {alertas.map((a) => <p key={a.chave} role="alert" data-alerta={a.tipo} className="rounded-2xl bg-white p-3 shadow-sm">{a.texto}</p>)}
    </section>
  );
}
