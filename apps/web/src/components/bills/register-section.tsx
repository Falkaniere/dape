'use client';

import Link from 'next/link';
import { RegistryForm } from '../accounts/registry-form';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { BUTTON_CONTORNO } from '../styles';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import { CardDaysForm } from './card-days-form';
import { Folded } from './folded';

/** What the screen is made of: bills, transactions, accounts and cards. Income and debts are registered in the guided steps. */
export function RegisterSection({ paymentMethods, cards, onChange, send }: { paymentMethods: PaymentMethodOption[]; cards: Bills['cards']; onChange: () => void; send: typeof fetch }) {
  return (
    <section aria-labelledby="register-title" className="pt-10">
      <h2 id="register-title" className="m-0 pb-3 font-heading text-[26px] leading-[1.2] font-bold">Cadastrar e lançar</h2>
      <Folded summary="Nova conta a pagar"><div className="pb-4"><RegistryForm type="bills" onChange={onChange} send={send} /></div></Folded>
      <Folded summary="Novo gasto ou entrada"><div className="mb-4 rounded-2xl bg-white p-4"><TransactionForm paymentMethods={paymentMethods} onChange={onChange} send={send} /></div></Folded>
      <Folded summary="Nova conta do banco ou cartão">
        <div className="flex flex-col gap-4 pb-4">
          <RegistryForm type="accounts" onChange={onChange} send={send} />
          <RegistryForm type="cards" accounts={paymentMethods.filter((m) => m.type === 'account')} onChange={onChange} send={send} />
        </div>
      </Folded>
      {cards.length > 0 && <Folded summary="Corrigir os dias de um cartão"><div className="pb-4"><CardDaysForm cards={cards} onChange={onChange} send={send} /></div></Folded>}
      <div className="flex gap-2.5 border-t border-line-light pt-4">
        <Link href="/first-run?step=incomes&from=accounts" className={`${BUTTON_CONTORNO} flex-1`}>Cadastrar renda</Link>
        <Link href="/first-run?step=bills&from=accounts" className={`${BUTTON_CONTORNO} flex-1`}>Cadastrar dívida</Link>
      </div>
    </section>
  );
}
