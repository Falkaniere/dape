import Link from 'next/link';
import type { Cents } from '@dape/core';
import type { DueItem } from '@/server/use-cases/get-now';
import { weekdayAndDay } from '../day-wording';
import { shortBrl } from '../money';

const TILE = 'flex min-h-11 flex-1 flex-col text-plum no-underline';
const TILE_LABEL = 'text-[14px] text-muted';

/** The money there is today and the next thing to pay, each leading to its screen. */
export function BalanceAndDue({ balance, nextDue }: { balance: Cents | null; nextDue: DueItem | null }) {
  return (
    <div className="flex gap-4">
      {balance !== null && (
        <Link href="/reserve" className={TILE}>
          <span className={TILE_LABEL}>Saldo hoje</span>{' '}
          <strong className={`text-[17px] ${balance < 0 ? 'text-alert' : ''}`}>{shortBrl(balance)}</strong>
        </Link>
      )}
      {nextDue !== null && (
        <Link href="/accounts" className={TILE}>
          <span className={TILE_LABEL}>{nextDue.daysLeft < 0 ? 'Conta vencida' : 'Próxima conta'}, {weekdayAndDay(nextDue.due, 'short')}</span>{' '}
          <strong className="text-[17px] break-words">{nextDue.description} <span className="whitespace-nowrap">{shortBrl(nextDue.amount)}</span></strong>
        </Link>
      )}
    </div>
  );
}
