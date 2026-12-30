import { consentDependencies } from '../composition';
import { TERMS_VERSION } from '../use-cases/ai/usage-control';
import { requireSession } from './user-data';

/** Whether the user of the session accepted the current AI terms and did not withdraw. */
export async function loadAiConsent(): Promise<boolean> {
  const claims = await requireSession();
  const { executor, usage } = consentDependencies();
  return executor.withUserDbTransaction(claims, (tx) => usage.currentConsent(tx, TERMS_VERSION));
}
