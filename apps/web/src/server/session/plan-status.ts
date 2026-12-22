import { SubscriptionsRepositorySql } from '../adapters/db/subscriptions-repository-sql';
import { handlerDependencies } from '../composition';
import { billingFromEnv } from '../infra/billing-flag';
import { planView } from '../use-cases/billing/plan-view';
import type { PlanView } from '../use-cases/billing/plan-view';
import { requireSession } from './user-data';

/** For pages: the plan of the signed-in user; `null` while billing is off. */
export async function loadPlanView(): Promise<PlanView | null> {
  const billing = billingFromEnv();
  if (!billing) return null;
  const claims = await requireSession();
  const { executor, clock } = handlerDependencies();
  return executor.withUserDbTransaction(claims, async (tx) => {
    const current = await new SubscriptionsRepositorySql().current(tx);
    const subscribed = Boolean(current?.subscriptionId) && current?.status !== 'canceled';
    return planView(await billing.current(tx), subscribed, clock.now());
  });
}
