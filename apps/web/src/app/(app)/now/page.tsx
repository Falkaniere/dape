import { redirect } from 'next/navigation';
import { NowPanel } from '@/components/now/now-panel';
import { loadUserData } from '@/server/session/user-data';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { getNow } from '@/server/use-cases/get-now';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, today } = await loadUserData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  const paymentMethods = [
    ...snapshot.cards.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, type: 'card' as const })),
    ...snapshot.accounts.map((a) => ({ id: a.id, name: a.name, type: 'account' as const })),
  ];
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <h1 className="sr-only">Agora</h1>
      <NowPanel now={getNow(snapshot, today)} settlement={getMonthSettlement(snapshot, today)} paymentMethods={paymentMethods} />
    </main>
  );
}
