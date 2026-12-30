'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CivilDate } from '@dape/core';
import type { Money } from '@/server/use-cases/get-money';
import type { MoneyAccount } from '@/server/use-cases/get-reserve';
import { RegistryForm } from '../accounts/registry-form';
import { Button } from '../button';
import { shortBrl } from '../money';
import { PageHeader } from '../page-header';
import { Sheet } from '../sheet';
import { BUTTON_CONTORNO, FIELD, LABEL } from '../styles';
import { MoveReserve } from './move-reserve';
import { ReportBalance } from './report-balance';
import { ReserveCard } from './reserve-card';
import { estimateInWords, headline, monthEndInWords, updatedInWords } from './wording';

const NO_RECOMMENDATION = 'O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.';

function AccountRow({ account: { name, balance, updatedAt, inCash }, today }: { account: MoneyAccount; today: CivilDate }) {
  return (
    <li className="flex min-h-16 items-center justify-between gap-3 border-b border-line py-2.5">
      <span className="flex min-w-0 flex-col">
        <span className="text-[17px] break-words">{name}</span>{' '}
        <span className="text-[14px] text-muted">{updatedInWords(updatedAt, today)}{!inCash && '. Fora do saldo do dia a dia'}</span>
      </span>{' '}
      {balance !== null && <strong className={`text-[17px] whitespace-nowrap ${balance < 0 ? 'text-alert' : ''}`}>{shortBrl(balance)}</strong>}
    </li>
  );
}

/** Which account and its balance today. The reserve asks before going down. */
function UpdateBalance({ money: { accounts, reserve }, onChange, send }: { money: Money; onChange: () => void; send: typeof fetch }) {
  const all = [...accounts, ...reserve.accounts];
  // The one without a balance is what is missing.
  const [chosen, setChosen] = useState((accounts.find((a) => a.balance === null) ?? all[0])?.id);
  const account = all.find((a) => a.id === chosen);
  if (account === undefined) return null;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="m-0 font-heading text-[22px] font-bold">Atualizar saldo</h2>
      {all.length > 1 && (
        <div className="flex flex-col gap-1">
          <label htmlFor="balance-account" className={LABEL}>Qual conta</label>
          <select id="balance-account" className={FIELD} value={account.id} onChange={(e) => setChosen(e.target.value)}>
            {all.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      )}
      <ReportBalance
        key={account.id} accountId={account.id} accountName={account.name}
        reserveNow={reserve.accounts.some((a) => a.id === account.id) ? account.balance : null} onChange={onChange} send={send}
      />
    </div>
  );
}

/** Seu dinheiro: what there is today, how the month ends and the reserve apart. */
export function MoneyPanel({ money, today, send = (...a) => fetch(...a) }: { money: Money; today: CivilDate; send?: typeof fetch }) {
  const router = useRouter();
  const [open, setOpen] = useState<'balance' | 'account' | 'move' | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { balance, monthEnd, accounts, reserve } = money;

  const reported = (list: MoneyAccount[]) => list.some((a) => a.balance !== null);
  const canMove = reported(reserve.accounts) && reported(accounts);

  function show(sheet: 'balance' | 'account' | 'move') {
    setDone(null);
    setOpen(sheet);
  }
  function saved(message: string) {
    setOpen(null);
    setDone(message);
    router.refresh();
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col pb-8">
      <PageHeader title="Seu dinheiro" back={{ href: '/now', label: 'Voltar para Agora' }} />
      <div className="flex flex-col gap-2.5 px-5 pt-2">
        <h2 className={`m-0 font-heading text-[28px] leading-[1.15] font-bold text-balance ${balance !== null && balance < 0 ? 'text-alert' : ''}`}>
          {headline(balance, accounts.filter((a) => a.inCash).length)}
        </h2>
        {monthEnd !== null && <p className="m-0 text-base leading-[1.45]">{monthEndInWords(monthEnd)}</p>}
        {monthEnd !== null && monthEnd.estimate > 0 && (
          <p className="m-0 text-[14px] leading-[1.4] text-muted">{estimateInWords(monthEnd.estimate)}</p>
        )}
        {accounts.length > 0 && <ul aria-label="Contas" className="m-0 mt-3 list-none border-t border-line p-0">{accounts.map((a) => <AccountRow key={a.id} account={a} today={today} />)}</ul>}
        <div className="flex gap-2.5">
          {accounts.length + reserve.accounts.length > 0 && <Button className="h-12 flex-1 !px-2" onClick={() => show('balance')}>Atualizar saldo</Button>}
          <button type="button" className={`${BUTTON_CONTORNO} h-12 flex-1 !rounded-xl bg-white !px-2`} onClick={() => show('account')}>Adicionar conta</button>
        </div>
        {done !== null && <p role="status" className="m-0 font-bold">{done}</p>}
        <div className="pt-6"><ReserveCard reserve={reserve} onMove={canMove ? () => show('move') : undefined} /></div>
        <p className="m-0 pt-2 text-[14px] leading-[1.4] text-muted">{NO_RECOMMENDATION}</p>
      </div>
      {open === 'balance' && (
        <Sheet label="Atualizar saldo" onDismiss={() => setOpen(null)}>
          <UpdateBalance money={money} onChange={() => saved('Saldo atualizado.')} send={send} />
        </Sheet>
      )}
      {open === 'move' && (
        <Sheet label="Usar ou guardar na reserva" onDismiss={() => setOpen(null)} closeInContent>
          <MoveReserve reserves={reserve.accounts} accounts={accounts} onDone={() => saved('Saldos atualizados.')} onCancel={() => setOpen(null)} send={send} />
        </Sheet>
      )}
      {open === 'account' && (
        <Sheet label="Adicionar conta" onDismiss={() => setOpen(null)}>
          <RegistryForm type="accounts" onChange={() => saved('Conta adicionada. Informe o saldo dela em “Atualizar saldo”.')} send={send} />
        </Sheet>
      )}
    </div>
  );
}
