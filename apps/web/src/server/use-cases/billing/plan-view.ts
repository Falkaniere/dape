import type { Entitlement } from '../../ports/entitlement-repository';

export interface PlanView {
  /** Why chat and document upload are off; `null` when they work. */
  blocked: string | null;
  notice: { text: string; href: string; action: string } | null;
  /** Has a subscription at the provider that has not ended. */
  subscribed: boolean;
  plan: Entitlement['plan'];
  /** Day of the first charge when subscribing now; `null`: charged right away. */
  firstCharge: string | null;
  /** Situation shown in Settings. */
  situation: string;
  documentsUsed: number;
  documentsLimit: number;
  /** Documents left for a several-files import; `null` when the plan has no such import. */
  multiMonthSlots: number | null;
}

const DAY = 86_400_000;
const WARN_BEFORE = 2 * DAY;
/** Below this the provider charges immediately (same rule as the checkout). */
const MIN_TRIAL = 2 * DAY;
const GRACE = 7 * DAY;

const day = (date: Date): string => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(date);

function blockedText(e: Entitlement): string {
  const rest = 'Seu Mapa e seus dados continuam aqui. Para voltar a conversar e enviar documentos, escolha um plano.';
  if (e.status === 'trialing') return `Seu teste grátis acabou. ${rest}`;
  if (e.pastDueSince) return 'Sua assinatura está pausada por falta de pagamento. Seus dados continuam aqui.';
  return `Sua assinatura acabou. ${rest}`;
}

function notice(e: Entitlement, subscribed: boolean, now: Date): PlanView['notice'] {
  if (e.access === 'trial' && !subscribed && e.trialEndsAt.getTime() - now.getTime() <= WARN_BEFORE) {
    return { text: `Seu teste grátis termina em ${day(e.trialEndsAt)}. Escolha um plano para continuar conversando.`, href: '/plans', action: 'Ver planos' };
  }
  if (e.access === 'grace' && e.pastDueSince) {
    const until = day(new Date(e.pastDueSince.getTime() + GRACE));
    return { text: `Não conseguimos cobrar sua assinatura. Atualize o pagamento até ${until} para não perder o chat.`, href: '/settings', action: 'Atualizar pagamento' };
  }
  return null;
}

function situation(e: Entitlement, subscribed: boolean): string {
  if (e.access === 'read_only') return 'Sem assinatura ativa.';
  if (e.access === 'trial') return `Teste grátis até ${day(e.trialEndsAt)}.${subscribed ? ' Depois disso, a assinatura é cobrada.' : ''}`;
  if (e.access === 'grace') return 'Pagamento atrasado.';
  if (!e.currentPeriodEnd) return 'Assinatura ativa.';
  const end = day(e.currentPeriodEnd);
  return e.cancelAtPeriodEnd || e.status === 'canceled' ? `Cancelada. O acesso vale até ${end}.` : `Próxima cobrança em ${end}.`;
}

/** What the screens say about the plan. The server's checks do not depend on this. */
export function planView(e: Entitlement, subscribed: boolean, now: Date): PlanView {
  const keepsTrial = e.access === 'trial' && e.trialEndsAt.getTime() - now.getTime() > MIN_TRIAL;
  return {
    blocked: e.access === 'read_only' ? blockedText(e) : null,
    notice: notice(e, subscribed, now),
    subscribed,
    plan: e.plan,
    firstCharge: keepsTrial ? day(e.trialEndsAt) : null,
    situation: situation(e, subscribed),
    documentsUsed: e.documentsUsed,
    documentsLimit: e.documentsLimit,
    multiMonthSlots: e.multiMonth ? Math.max(0, e.documentsLimit - e.documentsUsed) : null,
  };
}
