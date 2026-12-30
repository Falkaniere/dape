'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { formatBrDate, formatBrl, referenceMonthOf } from '@dape/core';
import type { CivilDate } from '@dape/core';
import type { MonthSettlement, SettlementItem } from '@/server/use-cases/settlement/get-month-settlement';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { dayAndMonth } from '../day-wording';
import { FormError } from '../first-run/form-field';
import { ReportBalance } from '../money-screen/report-balance';
import { BUTTON_TEXT, CARD, TITLE_SECAO } from '../styles';

const GENERIC_ERROR = 'Não deu para salvar agora. Tente de novo.';
const TITLE = 'O que já passou pelo seu saldo?';

interface Props {
  settlement: MonthSettlement | null;
  onChange: () => void;
  send: typeof fetch;
}

function ItemOption({ item, balanceDate, checked, onToggle }: { item: SettlementItem; balanceDate: CivilDate; checked: boolean; onToggle: () => void }) {
  const isLate = referenceMonthOf(item.date) < referenceMonthOf(balanceDate);
  return (
    <label className="flex min-h-12 items-center gap-3 border-t border-line-light py-1.5">
      <input type="checkbox" className="size-5 flex-none accent-accent" checked={checked} onChange={onToggle} />
      <span className="min-w-0 flex-1 break-words">{item.description}, {isLate ? `venceu em ${dayAndMonth(item.date)}` : `dia ${Number(item.date.slice(8, 10))}`}</span>{' '}
      <strong className="whitespace-nowrap">{formatBrl(item.amount)}</strong>
    </label>
  );
}

/** Balances of different days cannot answer the question together: the ones not from today come first. */
function OutdatedBalances({ settlement, onChange, send }: { settlement: MonthSettlement; onChange: () => void; send: typeof fetch }) {
  return (
    <details open={settlement.needsAnswer}>
      <summary className="min-h-11 cursor-pointer content-center"><h3 className={`${TITLE_SECAO} inline`}>Atualize seus saldos</h3></summary>
      <p className="m-0 pb-3 text-[15px] leading-[1.4]">
        Seus saldos foram informados em dias diferentes. Informe os de hoje para o app saber o que já foi pago e recebido neste mês.
      </p>
      {settlement.outdatedBalances.map((a) => <ReportBalance key={a.id} accountId={a.id} accountName={a.name} send={send} onChange={onChange} />)}
    </details>
  );
}

/** Asks which bills and incomes of the month the reported balance already had; the rest the projection counts as still to come. */
export function MonthSettlementCard({ settlement, onChange, send }: Props) {
  const key = useRef<string | null>(null);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [recorded, setRecorded] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    key.current = null; // another choice is another request
    setChecked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function post(url: string, body: object) {
    return requestJson<{ transaction_ids: string[] }>(send, url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    key.current ??= crypto.randomUUID();
    setSending(true);
    setError(null);
    const r = await post('/api/map/settlement', { idempotency_key: key.current, ids: [...checked] });
    setSending(false);
    if (!r.ok) return setError(r.body.error?.message ?? GENERIC_ERROR);
    key.current = null;
    setChecked(new Set());
    setRecorded((before) => [...before, ...(r.body.transaction_ids ?? [])]);
    onChange();
  }

  async function undo() {
    setSending(true);
    setError(null);
    let left = recorded;
    for (const id of recorded) {
      const r = await post(`/api/transactions/${id}/undo`, {});
      if (!r.ok) {
        setError(r.body.error?.message ?? GENERIC_ERROR);
        break;
      }
      left = left.filter((x) => x !== id);
    }
    setRecorded(left);
    setSending(false);
    onChange();
  }

  if (settlement === null && recorded.length === 0) return null;
  return (
    <div className={CARD}>
      {recorded.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="m-0">Anotado: isso já estava no seu saldo.</p>
          <button type="button" className={BUTTON_TEXT} disabled={sending} onClick={() => void undo()}>Desfazer</button>
        </div>
      )}
      {settlement !== null && settlement.outdatedBalances.length > 0 && <OutdatedBalances settlement={settlement} onChange={onChange} send={send} />}
      {settlement !== null && settlement.outdatedBalances.length === 0 && (
        <details open={settlement.needsAnswer}>
          <summary className="min-h-11 cursor-pointer content-center"><h3 className={`${TITLE_SECAO} inline`}>{TITLE}</h3></summary>
          <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3">
            <p className="m-0 text-[15px] leading-[1.4]">
              Marque o que já tinha sido pago ou recebido quando você informou o saldo, em {formatBrDate(settlement.balanceDate)}. O que ficar sem marcar, a projeção conta que ainda vai sair ou entrar.
            </p>
            <div>
              {settlement.items.map((i) => <ItemOption key={i.id} item={i} balanceDate={settlement.balanceDate} checked={checked.has(i.id)} onToggle={() => toggle(i.id)} />)}
            </div>
            <Button type="submit" className="h-12" disabled={sending || checked.size === 0}>Salvar</Button>
          </form>
        </details>
      )}
      <FormError message={error} />
    </div>
  );
}
