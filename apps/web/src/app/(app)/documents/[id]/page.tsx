import { notFound } from 'next/navigation';
import { DocumentReview } from '@/components/documents/document-review';
import { PageHeader } from '@/components/page-header';
import { batchReadDependencies } from '@/server/documents-composition';
import { loadSpendingData, requireSession } from '@/server/session/user-data';
import { categoryOptionsOf } from '@/server/use-cases/category-options-of';
import { getReview } from '@/server/use-cases/documents/get-review';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';

export const dynamic = 'force-dynamic';

/** Conferir fatura (docs/redesign/screens/08-document-review.png). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await requireSession();
  const [batch, { snapshot, ceilings }] = await Promise.all([getReview(batchReadDependencies(), claims, id), loadSpendingData()]);
  if (batch === null) notFound();
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[104px] lg:px-[max(0px,calc(50%-18rem))] lg:pb-8">
      <PageHeader title={batch.statementMonth === null ? 'Conferir documento' : 'Conferir fatura'} back={{ href: '/chat', label: 'Voltar para a Conversa' }} />
      <div className="px-5 pt-3"><DocumentReview batch={batch} paymentMethods={paymentMethodsOf(snapshot)} categories={categoryOptionsOf(snapshot, ceilings)} /></div>
    </main>
  );
}
