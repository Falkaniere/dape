import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { DateCivil, Snapshot } from '@dape/core';
import { requestGetUser } from '../use-cases/request-get-user';
import { proposalsGateDependencies } from '../composition';
import type { ClaimsUser } from '../ports/executor-transactional';

/** For pages (server components): claims of the verified session, or redirects to /login. */
export async function requireSession(): Promise<ClaimsUser> {
  const dep = proposalsGateDependencies();
  const jar = await cookies();
  const cab = await headers();
  const claims = await requestGetUser(
    { authorization: cab.get('authorization'), cookies: Object.fromEntries(jar.getAll().map((c) => [c.name, c.value])) },
    dep.verifier,
  );
  if (claims === null) redirect('/login');
  return claims;
}

export async function userLoadData(): Promise<{ snapshot: Snapshot; today: DateCivil; versionData: number }> {
  const claims = await requireSession();
  const dep = proposalsGateDependencies();
  const { snapshot, versionData } = await dep.executor.withUserTransaction(claims, (tx) => dep.snapshot.load(tx));
  return { snapshot, today: dep.clock.today(), versionData };
}
