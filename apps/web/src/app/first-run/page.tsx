import { FirstRunWizard } from '@/components/first-run/first-run-wizard';
import { loadUserData } from '@/server/session/user-data';
import { getFirstRun } from '@/server/use-cases/first-run/get-first-run';

export const dynamic = 'force-dynamic';

/** Guided first run (docs/superpowers/specs/2026-12-21-guided-first-run-design.md). */
export default async function Page() {
  const { snapshot, today } = await loadUserData();
  return <FirstRunWizard data={getFirstRun(snapshot, today)} today={today} />;
}
