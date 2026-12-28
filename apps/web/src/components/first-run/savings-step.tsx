import Link from 'next/link';
import { formatBrl } from '@dape/core';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import type { MonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { RegistryForm } from '../accounts/registry-form';
import { ReportBalance } from '../money-screen/report-balance';
import { MonthSettlementCard } from '../settlement/month-settlement-card';
import { CARD } from '../styles';

const SUMMARY = 'flex min-h-11 cursor-pointer items-center font-bold';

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
              <details className="border-t border-line-light">
                <summary className={SUMMARY}>Corrigir saldo</summary>
                <ReportBalance accountId={c.id} accountName={c.name} send={send} onChange={onChange} />
              </details>
            </>
          )}
        </section>
      ))}
      <MonthSettlementCard settlement={settlement} send={send} onChange={onChange} />
      <details className="rounded-2xl bg-sky-2 px-4">
        <summary className={SUMMARY}>Tenho dinheiro em outro lugar</summary>
        <div className="pb-4"><RegistryForm type="accounts" send={send} onChange={onChange} /></div>
      </details>
      {accounts.some((c) => c.balance !== null) && (
        <Link href="/first-run/statement" className="flex min-h-11 items-center text-[15px] text-plum underline underline-offset-4">
          Tem cartão de crédito? Envie a última fatura
        </Link>
      )}
    </>
  );
}
