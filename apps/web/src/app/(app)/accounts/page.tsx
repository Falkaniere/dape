import { AccountsPayableList } from '@/components/accounts/accounts-payable-list';
import { InstallmentList } from '@/components/accounts/installment-list';
import { ScreenForms } from '@/components/accounts/screen-forms';
import { getAccountsPayable } from '@/server/use-cases/get-accounts-payable';
import { loadUserData } from '@/server/session/user-data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, today } = await loadUserData();
  const data = getAccountsPayable(snapshot, today);
  const paymentMethods = [
    ...snapshot.accounts.map((c) => ({ id: c.id, name: c.name, type: 'account' as const })),
    ...snapshot.cards.map((c) => ({ id: c.id, name: c.name, type: 'card' as const })),
  ];
  return (
    <main className="flex flex-col gap-8 p-6">
      <h1 className="font-titulo text-2xl font-bold">Contas</h1>
      <AccountsPayableList periods={data.periods} />
      <InstallmentList installments={data.installments} />
      <ScreenForms paymentMethods={paymentMethods} />
    </main>
  );
}
