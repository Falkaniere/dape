import Link from 'next/link';
import { formatBrl } from '@dape/core';
import type { ItemAPagar } from '@/server/use-cases/get-accounts-payable';
import { dueInWords } from '../accounts/due-wording';

/** Shortcut to Contas on the plum panel (docs/screens/map.dc.html): the unpaid bill to look at first. */
export function NextBill({ bill }: { bill: ItemAPagar }) {
  return (
    <Link href="/accounts" className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-plum-2 px-3.5 py-2 text-base text-white no-underline">
      <span>{bill.daysLeft < 0 ? 'Conta vencida' : 'Próxima conta'}: <strong>{bill.description}, {dueInWords(bill)}</strong></span>
      <strong className="whitespace-nowrap">{formatBrl(bill.amount)}</strong>
    </Link>
  );
}
