import { notFound } from 'next/navigation';
import { PaymentConfirmation } from '@/components/billing/payment-confirmation';
import { PlanChoice } from '@/components/billing/plan-choice';
import { loadPlanView } from '@/server/session/plan-status';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const view = await loadPlanView();
  if (!view) notFound();
  const confirming = (await searchParams).payment === 'success' && !view.subscribed;
  return (
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-6 pt-14 pb-8 lg:pt-8">
        <h1 className="m-0 font-heading text-[26px] font-bold">Planos</h1>
        {confirming ? <PaymentConfirmation /> : <PlanChoice view={view} />}
      </div>
    </main>
  );
}
