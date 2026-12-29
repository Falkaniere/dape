import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import { RegistryForm } from '../accounts/registry-form';
import { Folded } from '../bills/folded';
import { FOLDED_CARD } from '../styles';
import { DebtsStep } from './debts-step';

interface Props {
  accounts: FirstRunAccount[];
  today: string;
  debtsOpen?: boolean;
  onChange: () => void;
  send: typeof fetch;
}

/** What leaves every month: the bills and, for who has them, booklets and debts, which weigh on the ceiling just the same. */
export function BillsStep({ accounts, today, debtsOpen = false, onChange, send }: Props) {
  return (
    <>
      <RegistryForm type="bills" onChange={onChange} send={send} />
      <div className={FOLDED_CARD}>
        <Folded summary="Tenho empréstimo, carnê ou outra dívida" open={debtsOpen}><div className="-mx-4 font-normal"><DebtsStep accounts={accounts} today={today} onChange={onChange} send={send} /></div></Folded>
      </div>
    </>
  );
}
