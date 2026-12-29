import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { categoryOptions } from '@/categories';
import { ConversationPanel } from '@/components/chat/conversation-panel';
import { NowPanel } from '@/components/now/now-panel';
import { isPhone } from '@/server/http/is-phone';
import { loadNoCard, loadSpendingData } from '@/server/session/user-data';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';
import { getNow } from '@/server/use-cases/get-now';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { ConversationBeside } from './conversation-beside';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { snapshot, ceilings, today } = await loadSpendingData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  const categories = categoryOptions([...ceilings.map((c) => c.category), ...snapshot.transactions.flatMap((t) => (t.category === null ? [] : [t.category]))]);
  return (
    <div className="flex flex-1 bg-mist">
      <main className="flex min-w-0 flex-1 flex-col pb-[72px] lg:pb-0">
        <h1 className="sr-only">Agora</h1>
        <NowPanel now={getNow(snapshot, today, { noCard: await loadNoCard() })} settlement={getMonthSettlement(snapshot, today)} paymentMethods={paymentMethodsOf(snapshot)} categories={categories} welcome={welcome === '1'} />
      </main>
      <ConversationPanel>
        {isPhone(await headers())
          ? <Link href="/chat" className="flex min-h-11 items-center px-5 text-plum underline underline-offset-[3px]">Abrir a conversa</Link>
          : <Suspense fallback={<p role="status" className="m-0 px-5 text-base text-muted">Abrindo a conversa…</p>}><ConversationBeside /></Suspense>}
      </ConversationPanel>
    </div>
  );
}
