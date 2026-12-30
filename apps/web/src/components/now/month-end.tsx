import Link from 'next/link';
import type { MonthEndHighlight } from '@/server/use-cases/get-now';
import { estimateInWords } from '../money-screen/wording';
import { shortBrl } from '../money';
import { fullMonth } from '../months';
import { BUTTON_TEXT } from '../styles';
import { WarningIcon } from './icons';
import { amountSize } from './wording';

/** Agora for who does not use a credit card: without a statement there is no ceiling, so the answer is how the month ends. */
export function MonthEnd({ highlight: { referenceMonth, endBalance, estimate, withoutIncome }, onAddCard }: { highlight: MonthEndHighlight; onAddCard: () => void }) {
  const negative = endBalance < 0;
  const amount = shortBrl(endBalance);
  return (
    <div className="flex flex-col gap-3 px-5">
      <h2 data-tour="number" className="m-0 flex flex-col font-heading text-[24px] leading-[1.15] xl:text-[30px] font-bold">
        <span>{fullMonth(referenceMonth)} termina {negative ? 'em' : 'com'}</span>{' '}
        <span className={`leading-none font-extrabold ${amountSize(amount)} ${negative ? 'text-alert' : ''}`}>{amount}</span>
      </h2>
      {negative && <p className="m-0 flex items-center gap-1.5 text-base font-bold text-alert"><WarningIcon /><span>Vai faltar dinheiro</span></p>}
      <p className="m-0 text-base leading-[1.45]">É o saldo de hoje com o que ainda entra e sai neste mês.</p>
      {withoutIncome && (
        <p className="m-0 flex flex-wrap items-center gap-x-2 text-base">
          Sem contar renda: você não informou nenhuma.{' '}
          <Link href="/first-run?step=incomes&from=now" className="flex min-h-11 items-center text-plum underline underline-offset-[3px]">Informar renda</Link>
        </p>
      )}
      {estimate > 0 && <p className="m-0 text-[14px] leading-[1.4] text-muted">{estimateInWords(estimate)}</p>}
      <p className="m-0 flex flex-wrap items-center gap-x-2 text-[15px] text-muted">
        Você disse que não usa cartão.{' '}<button type="button" className={`${BUTTON_TEXT} !text-[15px]`} onClick={onAddCard}>Adicionar cartão</button>
      </p>
    </div>
  );
}
