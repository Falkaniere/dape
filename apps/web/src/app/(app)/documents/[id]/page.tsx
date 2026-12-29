import { notFound } from 'next/navigation';
import { DocumentReview } from '@/components/documents/document-review';
import { PageHeader } from '@/components/page-header';
import { batchReadDependencies } from '@/server/documents-composition';
import { loadUserData, requireSession } from '@/server/session/user-data';
import { getReview } from '@/server/use-cases/documents/get-review';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';

export const dynamic = 'force-dynamic';

/** Conferir fatura (docs/redesign/screens/08-document-review.png). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const claims = await requireSession();
  const [batch, { snapshot }] = await Promise.all([getReview(batchReadDependencies(), claims, id), loadUserData()]);
  if (batch === null) notFound();
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[104px] lg:mx-auto lg:w-full lg:max-w-xl lg:pb-8">
      <PageHeader title={batch.statementMonth === null ? 'Conferir documento' : 'Conferir fatura'} back={{ href: '/chat', label: 'Voltar para a Conversa' }} />
      <div className="px-5 pt-3"><DocumentReview batch={batch} paymentMethods={paymentMethodsOf(snapshot)} /></div>
    </main>
  );
}
