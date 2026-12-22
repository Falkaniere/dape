import type { Entitlement } from '../../ports/entitlement-repository';

export type AccessRefusal = 'trial_ended' | 'subscription_inactive';

/** Why a read-only user was refused. */
export function accessRefusal(entitlement: Entitlement): AccessRefusal {
  return entitlement.status === 'trialing' ? 'trial_ended' : 'subscription_inactive';
}

/** The number comes from the plan in the database, never from fixed text. */
export function documentLimitText(entitlement: Entitlement): string {
  const { access, plan, documentsLimit } = entitlement;
  if (access === 'trial') {
    return `Você já usou os ${documentsLimit} documentos do teste grátis. Para enviar mais, escolha um plano.`;
  }
  const start = `Você já usou os ${documentsLimit} documentos deste mês. O limite volta no dia 1º.`;
  return plan === 'basic' ? `${start} Se precisar de mais agora, mude para o Escada.` : `${start} Até lá, dá para lançar pelo formulário.`;
}
