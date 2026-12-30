import Link from 'next/link';
import type { Cents } from '@dape/core';
import type { DueItem } from '@/server/use-cases/get-now';
import { dayAndShortMonth, weekdayAndDay } from '../day-wording';
import { shortBrl } from '../money';

const TILE = 'flex min-h-11 flex-1 flex-col text-plum no-underline';
const TILE_LABEL = 'text-[14px] text-muted';
/** Further back, the day of the week no longer says which day it was. */
const WEEK = 7;
const TITLES = { bill: ['Próxima conta', 'Conta vencida'], statement: ['Próxima fatura', 'Fatura vencida'] } as const;

/** Leads to Contas, where it is marked as paid. */
function NextDue({ item }: { item: DueItem }) {
  const overdue = item.daysLeft < 0;
  return (
    <Link href="/accounts" className={TILE}>
      <span className={TILE_LABEL}>{TITLES[item.kind][overdue ? 1 : 0]}, {item.daysLeft <= -WEEK ? dayAndShortMonth(item.due) : weekdayAndDay(item.due, 'short')}</span>{' '}
      <strong className="text-base break-words">{item.description} <span className="whitespace-nowrap">{shortBrl(item.amount)}</span></strong>
      {overdue && <>{' '}<span className="text-[14px] underline underline-offset-[3px]">Já pagou? Anote em Contas</span></>}
    </Link>
  );
}

/** The money there is today and the next thing to pay. */
export function BalanceAndDue({ balance, nextDue }: { balance: Cents | null; nextDue: DueItem | null }) {
  return (
    <div className="flex gap-4">
      {balance !== null && (
        <Link href="/money" className={TILE}>
          <span className={TILE_LABEL}>Saldo hoje</span>{' '}
          <strong className={`text-base ${balance < 0 ? 'text-alert' : ''}`}>{shortBrl(balance)}</strong>
        </Link>
      )}
      {nextDue !== null && <NextDue item={nextDue} />}
    </div>
  );
}
