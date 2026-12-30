import Link from 'next/link';
import type { MissingData as MissingKind } from '@dape/core';
import type { MissingHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { estimateInWords } from '../money-screen/wording';
import { Button } from '../button';
import { CheckIcon, EmptyIcon } from './icons';
import { monthName } from './wording';

interface Guide {
  title: string;
  why: string;
  /** Without an address, the card is added right here. */
  action: { label: string; href?: string };
}

const GUIDES: Record<MissingKind, Guide> = {
  card: {
    title: 'Falta o seu cartão para saber quanto cabe',
    why: 'Sem o fechamento e o vencimento, o app não sabe em qual fatura cada compra cai. Por isso ainda não mostra teto nem quanto cabe.',
    action: { label: 'Adicionar cartão' },
  },
  card_account: {
    title: 'Falta a conta que paga o cartão',
    why: 'Seu cartão é pago por uma conta que fica fora do saldo do dia a dia, como a reserva. Para calcular o teto, ele precisa ser pago por uma conta do dia a dia.',
    action: { label: 'Adicionar cartão' },
  },
  income: {
    title: 'Falta a sua renda para saber quanto cabe',
    why: 'O teto da fatura depende do que entra até o vencimento.',
    action: { label: 'Informar minha renda', href: '/first-run?step=incomes&from=now' },
  },
  balance: {
    title: 'Falta o seu saldo para saber quanto cabe',
    why: 'O teto da fatura parte do dinheiro que você tem hoje.',
    action: { label: 'Informar meu saldo', href: '/money' },
  },
};

/** Without a card there is no "quanto cabe": the balance is for the month end. */
const NO_CARD_BALANCE: Guide = {
  ...GUIDES.balance,
  title: 'Falta o seu saldo para saber como o mês termina',
  why: 'A conta parte do dinheiro que você tem hoje.',
};

const ACTION = 'min-h-13 w-full text-[17px]';

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <li className={`flex min-h-13 items-center gap-3 border-b border-line text-base ${value === null ? 'font-bold' : ''}`}>
      {value === null ? <EmptyIcon /> : <CheckIcon />}
      <span className="flex-1">{label}</span>{' '}<span className="whitespace-nowrap">{value ?? 'falta'}</span>
    </li>
  );
}

/** Agora before there is enough to calculate the ceiling (docs/redesign/screens/11-now-no-data.png). */
export function MissingData({ highlight: { missing, known, monthEnd, usesCard }, onAddCard }: { highlight: MissingHighlight; onAddCard: () => void }) {
  const { title, why, action } = usesCard ? GUIDES[missing[0] ?? 'card'] : NO_CARD_BALANCE;
  const { income, bills, balance } = known;
  const withCard = missing.includes('card') || missing.includes('card_account') ? null : 'cadastrado';
  return (
    <div className="flex flex-1 flex-col gap-4 px-5 pt-3 xl:flex-none">
      <h2 data-tour="number" className="m-0 font-heading text-[30px] leading-[1.15] font-bold text-balance">{title}</h2>
      <p className="m-0 text-base leading-[1.5]">{why}</p>
      <ul className="m-0 list-none border-t border-line p-0">
        <Row label={income?.day == null ? 'Renda' : `Renda, todo dia ${income.day}`} value={income === null ? null : shortBrl(income.amount)} />
        <Row label="Contas fixas por mês" value={bills === 0 ? 'nenhuma' : shortBrl(bills)} />
        <Row label="Saldo hoje" value={balance === null ? null : shortBrl(balance)} />
        <Row label="Cartão de crédito" value={usesCard ? withCard : 'não usa'} />
      </ul>
      {monthEnd !== null && (
        <p className="m-0 text-base leading-[1.5]">
          Não usa cartão? {capitalized(monthName(monthEnd.referenceMonth))} termina {monthEnd.endBalance < 0 ? 'em' : 'com'} {shortBrl(monthEnd.endBalance)}.
          {monthEnd.estimate > 0 && ` ${estimateInWords(monthEnd.estimate)}`}
        </p>
      )}
      <div className="mt-auto pt-2 xl:mt-0">
        {action.href === undefined
          ? <Button className={ACTION} onClick={onAddCard}>{action.label}</Button>
          : <Link href={action.href} className={`${ACTION} flex items-center justify-center rounded-xl bg-accent px-6 font-bold text-plum no-underline`}>{action.label}</Link>}
      </div>
    </div>
  );
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
