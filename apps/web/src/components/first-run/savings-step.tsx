import { formatBrl } from '@dape/core';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import type { MonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { RegistryForm } from '../accounts/registry-form';
import { Folded } from '../bills/folded';
import { ReportBalance } from '../money-screen/report-balance';
import { MonthSettlementCard } from '../settlement/month-settlement-card';
import { CARD, FOLDED_CARD } from '../styles';

interface Props {
  accounts: FirstRunAccount[];
  settlement: MonthSettlement | null;
  onChange: () => void;
  send: typeof fetch;
}

/** Today's balance of each account (the projection starts from it), any other place with money, and what that balance already had of the month. */
export function SavingsStep({ accounts, settlement, onChange, send }: Props) {
  return (
    <>
      {accounts.map((c) => (
        <section key={c.id} aria-label={c.name} className={CARD}>
          {c.balance === null ? (
            <ReportBalance accountId={c.id} accountName={c.name} send={send} onChange={onChange} />
          ) : (
            <>
              <p className="m-0 flex justify-between gap-3"><span>{c.name}</span><strong className="whitespace-nowrap">{formatBrl(c.balance)}</strong></p>
              <Folded summary="Corrigir saldo">
                <ReportBalance accountId={c.id} accountName={c.name} send={send} onChange={onChange} />
              </Folded>
            </>
          )}
        </section>
      ))}
      <MonthSettlementCard settlement={settlement} send={send} onChange={onChange} />
      <div className={FOLDED_CARD}>
        <Folded summary="Tenho dinheiro em outro lugar"><div className="pb-4 font-normal"><RegistryForm type="accounts" send={send} onChange={onChange} /></div></Folded>
      </div>
    </>
  );
}
