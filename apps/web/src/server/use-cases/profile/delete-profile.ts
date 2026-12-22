import type { PrivilegedStorage } from '../../ports/storage';
import type { UserDeletion, CodeVerifier, SubscriptionCancellation } from '../../ports/account-deletion';
import type { UserClaims } from '../../ports/db-transaction-executor';
import type { Logger } from '../../ports/logger';

export interface DeletionDependencies {
  codes: CodeVerifier;
  storage: PrivilegedStorage;
  profiles: UserDeletion;
  subscriptions: SubscriptionCancellation;
  logger: Logger;
}

export type DeletionResult =
  | { type: 'deleted' }
  | { type: 'refused'; reason: 'confirmation' | 'no_email' | 'code' | 'subscription' };

/**
 * Requires typing "excluir" and the OTP code of the user's own e-mail. Order: subscription (abort if it cannot be cancelled) → Storage files → Auth user (service_role)
 * → database cascade. Records only an anonymous counter (no id, e-mail or amount).
 */
export async function deleteProfile(
  dep: DeletionDependencies,
  claims: UserClaims,
  input: { confirmation: string; code: string },
): Promise<DeletionResult> {
  if (input.confirmation.trim().toLowerCase() !== 'excluir') return { type: 'refused', reason: 'confirmation' };
  if (!claims.email) return { type: 'refused', reason: 'no_email' };
  if (!(await dep.codes.verify(claims.email, input.code.trim()))) return { type: 'refused', reason: 'code' };
  try {
    await dep.subscriptions.cancelFor(claims.sub);
  } catch {
    dep.logger.error({ route: 'account/cancel_subscription', status: 502, duration_ms: 0 });
    return { type: 'refused', reason: 'subscription' };
  }
  await dep.storage.deletePrefix(claims.sub);
  await dep.profiles.deleteValue(claims.sub);
  dep.logger.info({ route: 'conta/excluida', status: 200, duration_ms: 0 });
  return { type: 'deleted' };
}
