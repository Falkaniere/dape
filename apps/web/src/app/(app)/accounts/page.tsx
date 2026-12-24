import { AccountsPayableList } from '@/components/accounts/accounts-payable-list';
import { AddBill } from '@/components/accounts/add-bill';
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
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 pt-14 pb-8 lg:pt-8">
      <h1 className="sr-only">Contas</h1>
      <AccountsPayableList periods={data.periods} action={<AddBill />} />
      <InstallmentList installments={data.installments} />
      <ScreenForms paymentMethods={paymentMethods} />
      </div>
    </main>
  );
}
