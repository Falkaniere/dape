'use client';

import { useState } from 'react';
import { formatBrl } from '@dape/core';
import type { CategoryOption } from '@/categories';
import type { SpendingItem } from '@/server/use-cases/spending/get-spending';
import { CategoryField } from '../category-field';
import { FormError } from '../first-run/form-field';
import { BUTTON_CONTORNO } from '../styles';
import { usePost } from '../use-post';
import { itemDetail } from './wording';

interface Props {
  item: SpendingItem;
  options: readonly CategoryOption[];
  onCorrect: () => void;
  onChanged: () => void;
  onUndone: () => void;
  send: typeof fetch;
}

function undoWarning({ installment }: SpendingItem): string {
  if (installment !== null) return `Desfazer a compra inteira? As ${installment.total} parcelas saem de todas as faturas.`;
  return 'Desfazer? O lançamento sai das contas, mas não é apagado.';
}

/** Why it cannot be corrected here, and what to do instead. */
function blockedHint({ tied, counterpart, correction }: SpendingItem): string | null {
  if (tied === 'refund') return 'Essa compra já tem um estorno. Para mudar ou desfazer, desfaça primeiro o estorno.';
  if (tied === 'payback') return `Essa compra já tem um pagamento anotado. Para mudar ou desfazer, desfaça primeiro o pagamento, em “De ${counterpart ?? 'terceiros'}”.`;
  return correction === null ? 'Para corrigir o valor ou a data, desfaça e lance de novo.' : null;
}

/** Tapping the row opens what can be done with it. Undoing asks first, because there is no way back on the screen. */
export function TransactionRow({ item, options, onCorrect, onChanged, onUndone, send }: Props) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const category = usePost(send, onChanged);
  const undo = usePost(send, onUndone);
  const hint = blockedHint(item);
  return (
    <li className="border-t border-line-light">
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setConfirming(false); }} className="flex min-h-14 w-full items-center justify-between gap-3 border-0 bg-transparent px-0 py-2.5 text-left text-plum">
        <span className="flex min-w-0 flex-col">
          <span className="text-[17px] break-words">{item.description}</span>{' '}
          <span className="text-[15px] break-words text-muted">{itemDetail(item)}</span>
        </span>{' '}
        <strong className="text-[17px] whitespace-nowrap">{formatBrl(item.amount)}</strong>
      </button>
      {open && (
        <div className="flex flex-col gap-3 pb-4">
          {item.canClassify && !confirming && (
            <CategoryField options={options} value={item.category} disabled={category.sending} onChange={(chosen) => void category.post(`/api/transactions/${item.id}/category`, { category: chosen })} />
          )}
          {confirming && <p className="m-0 text-base leading-[1.4]">{undoWarning(item)}</p>}
          <div className="flex gap-2.5">
            {!confirming && item.correction !== null && <button type="button" className={`${BUTTON_CONTORNO} flex-1`} onClick={onCorrect}>Corrigir</button>}
            {!confirming && item.tied === null && <button type="button" className={`${BUTTON_CONTORNO} flex-1`} onClick={() => setConfirming(true)}>Desfazer</button>}
            {confirming && <button type="button" className={`${BUTTON_CONTORNO} flex-1`} onClick={() => setConfirming(false)}>Manter</button>}
            {confirming && <button type="button" disabled={undo.sending} className={`${BUTTON_CONTORNO} flex-1 font-bold`} onClick={() => void undo.post(`/api/transactions/${item.id}/undo`)}>Sim, desfazer</button>}
          </div>
          {!confirming && hint !== null && <p className="m-0 text-[15px] leading-[1.4] text-muted">{hint}</p>}
          <FormError message={category.error ?? undo.error} />
        </div>
      )}
    </li>
  );
}
