'use client';

import { useRouter } from 'next/navigation';
import { FormRegistry } from './form-registry';
import { FormEntry } from './form-entry';
import type { MethodOption } from './form-entry';

export function ScreenForms({ methods }: { methods: MethodOption[] }) {
  const router = useRouter();
  const update = () => router.refresh();
  const accounts = methods.filter((m) => m.type === 'account');
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl bg-white p-4">
        <FormEntry methods={methods} toChange={update} />
      </div>
      <details className="group rounded-2xl bg-sky-2 px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-bold">Cadastrar conta, cartão ou conta a pagar</summary>
        <div className="flex flex-col gap-4 pb-4">
          <FormRegistry type="accounts" toChange={update} />
          <FormRegistry type="cards" accounts={accounts} toChange={update} />
          <FormRegistry type="commitments" toChange={update} />
        </div>
      </details>
    </div>
  );
}
