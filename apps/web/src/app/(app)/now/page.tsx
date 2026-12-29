import { redirect } from 'next/navigation';
import { categoryOptions } from '@/categories';
import { NowPanel } from '@/components/now/now-panel';
import { loadNoCard, loadSpendingData } from '@/server/session/user-data';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';
import { getNow } from '@/server/use-cases/get-now';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { snapshot, ceilings, today } = await loadSpendingData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  const categories = categoryOptions([...ceilings.map((c) => c.category), ...snapshot.transactions.flatMap((t) => (t.category === null ? [] : [t.category]))]);
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <h1 className="sr-only">Agora</h1>
      <NowPanel now={getNow(snapshot, today, { noCard: await loadNoCard() })} settlement={getMonthSettlement(snapshot, today)} paymentMethods={paymentMethodsOf(snapshot)} categories={categories} welcome={welcome === '1'} />
    </main>
  );
}
