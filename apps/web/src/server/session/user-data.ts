import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { CivilDate, Snapshot } from '@dape/core';
import { NO_CARD_COOKIE, declaredNoCard } from '../use-cases/first-run/choose-no-card';
import { getRequestUser } from '../use-cases/get-request-user';
import { categoryCeilingDependencies, discrepancyDependencies, proposalsHandlerDependencies } from '../composition';
import type { CategoryCeiling } from '../ports/category-ceilings-repository';
import type { Discrepancy } from '../ports/discrepancies-repository';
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

/** Whether this user said, on this browser, that they use no credit card. */
export async function loadNoCard(): Promise<boolean> {
  const claims = await requireSession();
  return declaredNoCard((await cookies()).get(NO_CARD_COOKIE)?.value, claims);
}

export async function loadUserData(): Promise<{ snapshot: Snapshot; today: CivilDate; dataVersion: number }> {
  const claims = await requireSession();
  const dep = proposalsHandlerDependencies();
  const { snapshot, dataVersion } = await dep.executor.withUserDbTransaction(claims, (tx) => dep.snapshot.load(tx));
  return { snapshot, today: dep.clock.today(), dataVersion };
}

/** The snapshot, the category ceilings and what is still to be checked, read in the same transaction. */
export async function loadSpendingData(): Promise<{ snapshot: Snapshot; ceilings: CategoryCeiling[]; discrepancies: Discrepancy[]; today: CivilDate }> {
  const claims = await requireSession();
  const dep = proposalsHandlerDependencies();
  const { ceilings } = categoryCeilingDependencies();
  const { discrepancies } = discrepancyDependencies();
  const data = await dep.executor.withUserDbTransaction(claims, async (tx) => ({
    snapshot: (await dep.snapshot.load(tx)).snapshot, ceilings: await ceilings.load(tx), discrepancies: await discrepancies.pending(tx),
  }));
  return { ...data, today: dep.clock.today() };
}
