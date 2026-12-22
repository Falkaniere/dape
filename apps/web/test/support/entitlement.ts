import type { DocumentReservation, Entitlement, EntitlementRepository } from '@/server/ports/entitlement-repository';

export const entitlement = (over: Partial<Entitlement> = {}): Entitlement => ({
  access: 'trial', plan: 'basic', status: 'trialing', trialEndsAt: new Date('2027-03-08T12:00:00Z'), currentPeriodEnd: null, pastDueSince: null,
  cancelAtPeriodEnd: false, documentsUsed: 0, documentsLimit: 20, aiLimitMicrousd: 1_000_000, multiMonth: false, ...over,
});

/** In-memory billing that records what the use case asked for. */
export function fakeBilling(over: { entitlement?: Partial<Entitlement>; reservation?: DocumentReservation; aiCost?: boolean } = {}) {
  const calls: string[] = [];
  const billing: EntitlementRepository = {
    current: async () => entitlement(over.entitlement),
    reserveDocument: async (_tx, id) => (calls.push(`reserve ${id}`), over.reservation ?? 'ok'),
    consumeDocument: async (_tx, id) => void calls.push(`consume ${id}`),
    releaseDocument: async (_tx, id) => void calls.push(`release ${id}`),
    reserveAiCost: async (_tx, month, cost) => (calls.push(`cost ${month} ${cost}`), over.aiCost ?? true),
  };
  return { billing, calls };
}
