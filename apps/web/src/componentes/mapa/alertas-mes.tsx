import Link from 'next/link';
import { mesPorExtenso } from '@dape/core';
import type { Degrau } from '@dape/core';

const TEXTOS: Record<string, (mes: string) => string> = {
  caixa_negativo: (m) => `Em ${m} o caixa fica negativo, mesmo que a sua posição melhore. É o mês que não fecha.`,
  divida_cresce: (m) => `Em ${m} uma dívida ainda cresce mais do que você paga.`,
  renda_divergente: (m) => `Em ${m} a renda que chegou é diferente da que você contou.`,
};

/** Alertas dos meses num cartão céu sobre o painel ameixa (docs/telas/Mapa.dc.html), com o caminho para a Conversa. */
export function AlertasMes({ degraus }: { degraus: readonly Degrau[] }) {
  const alertas = degraus.slice(0, 24).flatMap((d) => d.alertas.map((a) => ({ chave: `${d.competencia}-${a}`, texto: (TEXTOS[a] ?? (() => a))(mesPorExtenso(d.competencia)), tipo: a })));
  if (alertas.length === 0) return null;
  return (
    <section aria-label="Alertas dos meses" className="flex flex-col gap-2.5 rounded-[14px] bg-ceu px-4 py-3.5 text-ameixa">
      {alertas.map((a) => <p key={a.chave} role="alert" data-alerta={a.tipo} className="text-base leading-[1.35]">{a.texto}</p>)}
      <Link href="/conversa" className="flex h-11 items-center justify-center rounded-[10px] bg-ameixa text-base font-bold text-white no-underline">
        Ver como resolver
      </Link>
    </section>
  );
}
