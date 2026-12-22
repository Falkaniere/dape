import { z } from 'zod';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import type { Clock } from '../../ports/clock';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { Logger } from '../../ports/logger';
import type { PaymentProvider } from '../../ports/payment-provider';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { StoredSubscription, SubscriptionsRepository } from '../../ports/subscriptions-repository';

export interface BillingHandlerDependencies {
  verifier: SessionVerifier;
  executor: DbTransactionExecutor;
  subscriptions: SubscriptionsRepository;
  clock: Clock;
  logger: Logger;
  /** `null` while billing is off. */
  payments: PaymentProvider | null;
}

/** The provider does not accept a first charge scheduled less than 48 hours ahead. */
const MIN_TRIAL_MS = 48 * 60 * 60 * 1000;
const schema = z.strictObject({ plan: z.enum(['basic', 'plus']) });

const failure = (status: number, field: string, message: string): ResponseHttp => ({ status, body: { error: { field, message } } });
const WITHOUT_SESSION = failure(401, 'session', 'Entre de novo para continuar.');
const UNAVAILABLE = failure(404, 'plan', 'A assinatura ainda não está disponível.');
const PROVIDER_DOWN = failure(502, 'plan', 'Não consegui abrir o pagamento agora. Tente de novo daqui a pouco.');

const own = (dep: BillingHandlerDependencies, claims: UserClaims): Promise<StoredSubscription | null> =>
  dep.executor.withUserDbTransaction(claims, (tx) => dep.subscriptions.current(tx));

async function redirectTo(dep: BillingHandlerDependencies, route: string, create: () => Promise<{ url: string }>): Promise<ResponseHttp> {
  try {
    return { status: 200, body: await create() };
  } catch {
    dep.logger.error({ route, status: 502, duration_ms: 0 });
    return PROVIDER_DOWN;
  }
}

/** POST /api/billing/checkout: opens the provider's payment page for the chosen plan. */
export async function handleCheckout(
  dep: BillingHandlerDependencies,
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  const payments = dep.payments;
  if (!payments) return UNAVAILABLE;
  const body = schema.safeParse(req.body);
  if (!body.success) return failure(422, 'plan', 'Escolha um dos planos.');
  const row = await own(dep, claims);
  // A second checkout would charge twice: changes of an open subscription go through the portal.
  if (row?.subscriptionId && row.status !== 'canceled') return failure(409, 'plan', 'Você já tem uma assinatura. Gerencie em Ajustes.');
  const keepsTrial = row !== null && row.trialEndsAt.getTime() - dep.clock.now().getTime() > MIN_TRIAL_MS;
  return redirectTo(dep, 'billing/checkout', () => payments.createCheckout({
    userId: claims.sub,
    email: claims.email ?? null,
    customerId: row?.customerId ?? null,
    plan: body.data.plan,
    trialEndsAt: keepsTrial ? row.trialEndsAt : null,
  }));
}

/** POST /api/billing/portal: card, receipts, plan change and cancellation live in the provider's portal. */
export async function handlePortal(dep: BillingHandlerDependencies, req: { credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  const payments = dep.payments;
  if (!payments) return UNAVAILABLE;
  const customerId = (await own(dep, claims))?.customerId;
  if (!customerId) return failure(409, 'plan', 'Você ainda não tem assinatura.');
  return redirectTo(dep, 'billing/portal', () => payments.createPortal(customerId));
}
