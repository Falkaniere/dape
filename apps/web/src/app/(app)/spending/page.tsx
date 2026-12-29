import { redirect } from 'next/navigation';
import { SpendingPanel } from '@/components/spending/spending-panel';
import { loadSpendingData } from '@/server/session/user-data';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';
import { getSpending } from '@/server/use-cases/spending/get-spending';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, ceilings, discrepancies, today } = await loadSpendingData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <SpendingPanel spending={getSpending(snapshot, ceilings, today)} discrepancies={discrepancies} today={today} paymentMethods={paymentMethodsOf(snapshot)} />
    </main>
  );
}
