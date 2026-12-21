'use client';

import { useRouter } from 'next/navigation';
import { RegistryForm } from './registry-form';
import { TransactionForm } from './transaction-form';
import type { PaymentMethodOption } from './transaction-form';

export function ScreenForms({ paymentMethods }: { paymentMethods: PaymentMethodOption[] }) {
  const router = useRouter();
  const update = () => router.refresh();
  const accounts = paymentMethods.filter((m) => m.type === 'account');
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl bg-white p-4">
        <TransactionForm paymentMethods={paymentMethods} onChange={update} />
      </div>
      <details className="group rounded-2xl bg-sky-2 px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-bold">Cadastrar conta, cartão ou conta a pagar</summary>
        <div className="flex flex-col gap-4 pb-4">
          <RegistryForm type="accounts" onChange={update} />
          <RegistryForm type="cards" accounts={accounts} onChange={update} />
          <RegistryForm type="bills" onChange={update} />
        </div>
      </details>
    </div>
  );
}
