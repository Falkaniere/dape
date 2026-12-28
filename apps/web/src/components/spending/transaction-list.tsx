'use client';

import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import type { CivilDate } from '@dape/core';
import type { Spending, SpendingItem } from '@/server/use-cases/spending/get-spending';
import { shortBrl } from '../money';
import { fullMonth } from '../months';
import { BUTTON_CONTORNO, FIELD } from '../styles';
import { dayHeading, matches } from './wording';

/** How many show before asking for the older ones. */
const FIRST = 8;

function Group({ title, items, row }: { title: string; items: readonly SpendingItem[]; row: (item: SpendingItem) => ReactNode }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="m-0 pt-5 pb-1.5 text-[15px] font-bold text-muted">{title}</h3>
      <ul className="m-0 list-none p-0">{items.map(row)}</ul>
    </section>
  );
}

interface Props {
  spending: Pick<Spending, 'basis' | 'month' | 'statements' | 'transactions' | 'outsideCard'>;
  today: CivilDate;
  row: (item: SpendingItem) => ReactNode;
}

/** The transactions by day, newest first; the installments and what was not on the card, apart. The search goes through all of them. */
export function TransactionList({ spending: { basis, month, statements, transactions, outsideCard }, today, row }: Props) {
  const id = useId();
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const searching = search.trim() !== '';
  const found = (items: readonly SpendingItem[]) => (searching ? items.filter((i) => matches(i, search)) : items);
  const purchases = found(transactions.filter((t) => t.installment === null));
  const installments = found(transactions.filter((t) => t.installment !== null));
  const outside = found(outsideCard?.transactions ?? []);
  const shown = all || searching ? purchases : purchases.slice(0, FIRST);
  const days = [...new Set(shown.map((t) => t.date))];
  const title = basis === 'month' ? 'Lançamentos do mês' : statements.length > 1 ? 'Lançamentos destas faturas' : 'Lançamentos desta fatura';

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col pt-6">
      <h2 id={`${id}-title`} className="m-0 pb-3 font-heading text-[23px] font-bold">{title}</h2>
      {transactions.length + (outsideCard?.transactions.length ?? 0) > 0
        ? (
          <span className="relative block">
            <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
            <input type="search" aria-label="Buscar por nome ou categoria" placeholder="Buscar por nome ou categoria" className={`${FIELD} w-full pl-12`} value={search} onChange={(e) => setSearch(e.target.value)} />
          </span>
        )
        : <p className="m-0">Nada lançado ainda.</p>}
      {searching && purchases.length + installments.length + outside.length === 0 && <p role="status" className="m-0 pt-4">Nada encontrado com “{search.trim()}”.</p>}
      {days.map((day) => <Group key={day} title={dayHeading(day, today)} items={shown.filter((t) => t.date === day)} row={row} />)}
      {shown.length < purchases.length && <button type="button" className={`${BUTTON_CONTORNO} mt-3`} onClick={() => setAll(true)}>Mostrar lançamentos anteriores</button>}
      <Group title="Parcelas de compras anteriores" items={installments} row={row} />
      {outsideCard !== null && outside.length > 0 && (
        <div className="pt-6">
          <h2 className="m-0 font-heading text-[23px] font-bold">Fora do cartão em {fullMonth(month).toLowerCase()}</h2>
          <p className="m-0 pt-1 text-base leading-[1.4]">{shortBrl(outsideCard.spending)} em Pix, débito ou dinheiro. Não entra na fatura nem nos tetos acima.</p>
          {outsideCard.thirdParties.map((p) => <p key={p.counterpart} className="m-0 pt-1 text-base leading-[1.4]">De {p.counterpart}: {shortBrl(p.amount)}. Não é gasto seu, por isso não está nessa soma.</p>)}
          <Group title="No mês" items={outside} row={row} />
        </div>
      )}
    </section>
  );
}
