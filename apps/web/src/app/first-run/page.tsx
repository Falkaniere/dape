import { FirstRunWizard } from '@/components/first-run/first-run-wizard';
import { loadNoCard, loadUserData } from '@/server/session/user-data';
import { getFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { isFirstRunStep, originOf } from '@/server/use-cases/first-run/steps';

export const dynamic = 'force-dynamic';

/** Guided first run (docs/superpowers/plans/2026-12-28-redesign-first-run.md). `?step=` opens one step directly; with `&from=`, only that one. */
export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string | string[]; from?: string | string[] }> }) {
  const { step, from } = await searchParams;
  const { snapshot, today } = await loadUserData();
  const noCard = await loadNoCard();
  return <FirstRunWizard data={getFirstRun(snapshot, today, { noCard, ...(isFirstRunStep(step) && { asked: step }) })} from={originOf(from)} today={today} />;
}
