'use client';

import type { PlanView } from '../../server/use-cases/billing/plan-view';
import { CARD, TITLE_SECAO } from '../styles';
import { BillingButton } from './billing-button';

/** Prices and limits shown to the user; the provider's prices and the database limits must match these. */
const PLANS = [
  { id: 'basic', name: 'Degrau', price: 'R$ 9,99 por mês', features: 'Conversa e 20 documentos por mês.' },
  { id: 'plus', name: 'Escada', price: 'R$ 19,90 por mês', features: 'Conversa, 60 documentos por mês e até 6 arquivos de uma vez.' },
] as const;

export function PlanChoice({ view }: { view: PlanView }) {
  if (view.subscribed) {
    return (
      <section className={CARD}>
        <p className="m-0">Você assina o {PLANS.find((p) => p.id === view.plan)?.name}.</p>
        <BillingButton path="/api/billing/portal">Gerenciar assinatura</BillingButton>
      </section>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {view.blocked !== null && <p className="m-0">{view.blocked}</p>}
      <p className="m-0">
        {view.firstCharge ? `Assinando agora, a primeira cobrança só acontece em ${view.firstCharge}, no fim do teste.` : 'A primeira cobrança é feita agora.'}
      </p>
      {PLANS.map((p) => (
        <section key={p.id} aria-labelledby={`plan-${p.id}`} className={CARD}>
          <h2 id={`plan-${p.id}`} className={TITLE_SECAO}>{p.name}</h2>
          <p className="m-0 font-bold">{p.price}</p>
          <p className="m-0">{p.features}</p>
          <BillingButton path="/api/billing/checkout" body={{ plan: p.id }}>Assinar o {p.name}</BillingButton>
        </section>
      ))}
      <p className="m-0 text-[15px] text-muted">Cartão ou Pix Automático, pela Stripe. No Pix, o extrato pode mostrar o nome Ebanx. Cancele quando quiser.</p>
    </div>
  );
}
