import type { StoragePrivileged } from '../../ports/storage';
import type { UserDeletion, CodeVerifier } from '../../ports/account-deletion';
import type { ClaimsUser } from '../../ports/executor-transactional';
import type { Logger } from '../../ports/logger';

export interface DeletionDependencies {
  codes: CodeVerifier;
  storage: StoragePrivileged;
  users: UserDeletion;
  logger: Logger;
}

export type DeletionResult =
  | { type: 'deleted' }
  | { type: 'refused'; reason: 'confirmation' | 'without_email' | 'code' };

/**
 * Requires typing "excluir" and the OTP code from the user's own email. Order: Storage files → user in Auth (service_role)
 * → database cascade. Records only an anonymous counter (no id, email or amount).
 */
export async function deleteAccount(
  dep: DeletionDependencies,
  claims: ClaimsUser,
  input: { confirmation: string; code: string },
): Promise<DeletionResult> {
  if (input.confirmation.trim().toLowerCase() !== 'excluir') return { type: 'refused', reason: 'confirmation' };
  if (!claims.email) return { type: 'refused', reason: 'without_email' };
  if (!(await dep.codes.verify(claims.email, input.code.trim()))) return { type: 'refused', reason: 'code' };
  await dep.storage.erasePrefix(claims.sub);
  await dep.users.deleteValue(claims.sub);
  dep.logger.info({ route: 'account/deleted', status: 200, duration_ms: 0 });
  return { type: 'deleted' };
}
