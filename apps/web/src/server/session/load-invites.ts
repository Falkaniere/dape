import type { WaitlistEntry } from '../ports/waitlist-repository';
import { invitesDependencies } from '../waitlist-composition';
import { requireSession } from './user-data';

export async function loadIsAdmin(): Promise<boolean> {
  const claims = await requireSession();
  const { executor, invites } = invitesDependencies();
  return executor.withUserDbTransaction(claims, (tx) => invites.isAdmin(tx));
}

/** `null` for who is not an admin. */
export async function loadWaitlist(): Promise<WaitlistEntry[] | null> {
  const claims = await requireSession();
  const { executor, invites } = invitesDependencies();
  return executor.withUserDbTransaction(claims, async (tx) => ((await invites.isAdmin(tx)) ? invites.list(tx) : null));
}
