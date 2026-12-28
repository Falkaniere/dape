import { redirect } from 'next/navigation';
import { MapPanel } from '@/components/map/map-panel';
import { mapDependencies } from '@/server/composition';
import { loadUserData, requireSession } from '@/server/session/user-data';
import { getAccountsPayable, nextBill } from '@/server/use-cases/get-accounts-payable';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await requireSession();
  const dep = mapDependencies();
  const [{ snapshot, today }, prefs] = await Promise.all([
    loadUserData(),
    dep.executor.withUserDbTransaction(claims, (tx) => dep.preferences.load(tx)),
  ]);
  if (needsFirstRun(snapshot)) redirect('/first-run');
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <h1 className="sr-only">Projeção</h1>
      <MapPanel
        snapshot={snapshot} today={today} initialDailySpending={prefs.dailySpending} initialStrategy={prefs.surplusStrategy}
        nextBill={nextBill(getAccountsPayable(snapshot, today))} settlement={getMonthSettlement(snapshot, today)}
      />
    </main>
  );
}
