import { MapPanel } from '@/components/map/map-panel';
import { mapDependencies } from '@/server/composition';
import { userLoadData, requireSession } from '@/server/session/user-data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await requireSession();
  const dep = mapDependencies();
  const [{ snapshot, today }, prefs] = await Promise.all([
    userLoadData(),
    dep.executor.withUserTransaction(claims, (tx) => dep.preferences.load(tx)),
  ]);
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <h1 className="sr-only">Mapa</h1>
      <MapPanel snapshot={snapshot} today={today} spendingDailyInitial={prefs.spendingDaily} strategyInitial={prefs.strategySurplus} />
    </main>
  );
}
