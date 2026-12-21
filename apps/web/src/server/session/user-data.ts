import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { CivilDate, Snapshot } from '@dape/core';
import { getRequestUser } from '../use-cases/get-request-user';
import { proposalsHandlerDependencies } from '../composition';
import type { UserClaims } from '../ports/db-transaction-executor';

/** For pages (server components): claims of the verified session, or redirects to /sign-in. */
export async function requireSession(): Promise<UserClaims> {
  const dep = proposalsHandlerDependencies();
  const jar = await cookies();
  const headerList = await headers();
  const claims = await getRequestUser(
    { authorization: headerList.get('authorization'), cookies: Object.fromEntries(jar.getAll().map((c) => [c.name, c.value])) },
    dep.verifier,
  );
  if (claims === null) redirect('/sign-in');
  return claims;
}

export async function loadUserData(): Promise<{ snapshot: Snapshot; today: CivilDate; dataVersion: number }> {
  const claims = await requireSession();
  const dep = proposalsHandlerDependencies();
  const { snapshot, dataVersion } = await dep.executor.withUserDbTransaction(claims, (tx) => dep.snapshot.load(tx));
  return { snapshot, today: dep.clock.today(), dataVersion };
}
