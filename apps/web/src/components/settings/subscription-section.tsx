import Link from 'next/link';
import type { PlanView } from '../../server/use-cases/billing/plan-view';
import { BillingButton } from '../billing/billing-button';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';

export function SubscriptionSection({ view }: { view: PlanView }) {
  return (
    <section aria-labelledby="title-subscription" className={CARD}>
      <h2 id="title-subscription" className={TITLE_SECAO}>Assinatura</h2>
      {view.subscribed && <p className="m-0 font-bold">Plano {view.plan === 'plus' ? 'Escada' : 'Degrau'}</p>}
      <p className="m-0">{view.situation}</p>
      {view.documentsLimit > 0 && <p className="m-0">{view.documentsUsed} de {view.documentsLimit} documentos usados.</p>}
      {view.subscribed
        ? <BillingButton path="/api/billing/portal">Gerenciar assinatura</BillingButton>
        : <Link href="/plans" className={BUTTON_CONTORNO}>Ver planos</Link>}
    </section>
  );
}
