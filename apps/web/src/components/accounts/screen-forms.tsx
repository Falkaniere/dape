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
    <div className="flex flex-col gap-8">
      <TransactionForm paymentMethods={paymentMethods} onChange={update} />
      <details>
        <summary className="min-h-11">Cadastrar conta, cartão ou conta a pagar</summary>
        <div className="flex flex-col gap-6 pt-4">
          <RegistryForm type="accounts" onChange={update} />
          <RegistryForm type="cards" accounts={accounts} onChange={update} />
          <RegistryForm type="bills" onChange={update} />
        </div>
      </details>
    </div>
  );
}
