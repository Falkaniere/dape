import { formatBrl } from '@dape/core';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import { RegistryForm } from '../accounts/registry-form';
import { ReportBalance } from '../reserve/report-balance';
import { CARD } from '../styles';

const SUMMARY = 'flex min-h-11 cursor-pointer items-center font-bold';

interface Props {
  accounts: FirstRunAccount[];
  onChange: () => void;
  send: typeof fetch;
}

/** Today's balance of each account (the Map starts from it) and any other place with money. */
export function SavingsStep({ accounts, onChange, send }: Props) {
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
      <details className="rounded-2xl bg-sky-2 px-4">
        <summary className={SUMMARY}>Tenho dinheiro em outro lugar</summary>
        <div className="pb-4"><RegistryForm type="accounts" send={send} onChange={onChange} /></div>
      </details>
    </>
  );
}
