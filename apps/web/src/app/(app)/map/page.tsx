import { MapPanel } from '@/components/map/map-panel';
import { mapDependencies } from '@/server/composition';
import { loadUserData, requireSession } from '@/server/session/user-data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await requireSession();
  const dep = mapDependencies();
  const [{ snapshot, today }, prefs] = await Promise.all([
    loadUserData(),
    dep.executor.withUserDbTransaction(claims, (tx) => dep.preferences.load(tx)),
  ]);
  return (
    <main className="flex flex-col gap-6 p-6">
      <h1 className="font-titulo text-2xl font-bold">Mapa</h1>
      <MapPanel snapshot={snapshot} today={today} initialDailySpending={prefs.dailySpending} initialStrategy={prefs.surplusStrategy} />
    </main>
  );
}
