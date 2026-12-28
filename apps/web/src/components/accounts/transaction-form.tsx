'use client';

import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { requestJson } from '../../client/request-json';
import type { CategoryOption } from '@/categories';
import { Button } from '../button';
import { CategoryField } from '../category-field';
import { BUTTON_TEXT, FIELD, LABEL, TITLE_SECAO } from '../styles';
import type { TransactionDraft, UnreadField } from '@/server/validation/transaction-input';

export interface PaymentMethodOption {
  id: string;
  name: string;
  type: 'account' | 'card';
}

/** A retry of a save whose reply was lost: the server kept the first version. */
export const ALREADY_SAVED = 'Já tinha sido salvo na primeira tentativa. Se você mudou algo depois, essa mudança não entrou.';

interface Props {
  paymentMethods: PaymentMethodOption[];
  onChange?: () => void;
  send?: typeof fetch;
  title?: string;
  /** Starting values: the original chat text when the AI failed, or the proposal being corrected. */
  initial?: Partial<TransactionDraft>;
  /** Proposal this transaction takes the place of: the server discards it together with the save. */
  replacesProposalId?: string;
  /** Recorded transaction this one corrects: the server undoes it together with the save. */
  replacesTransactionId?: string;
  /** With them, the form also asks for the category of an expense. */
  categories?: readonly CategoryOption[];
  onSaved?: (created: CreatedTransaction) => void;
}

export interface CreatedTransaction {
  transactionId: string;
  summary: string;
  effects: string[];
  repeated?: boolean;
}

/**
 * Manual form: same input as the AI (`TransactionInput`), sent to POST /api/transactions, which creates the proposal
 * and then confirms it. The `idempotency_key` stays stable per attempt: a double click creates only 1 transaction.
 */
export function TransactionForm({
  paymentMethods, onChange, send = (...a) => fetch(...a), title = 'Lançar um gasto ou uma entrada', initial = {}, replacesProposalId, replacesTransactionId, categories, onSaved,
}: Props) {
  const id = useId();
  const key = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string[] | null>(null);
  const [created, setCreated] = useState<CreatedTransaction | null>(null);
  const [undone, setUndone] = useState(false);
  const [type, setType] = useState(initial.type ?? 'expense');
  const [category, setCategory] = useState(initial.category ?? null);
  const [keepLink, setKeepLink] = useState(true);
  const [keepCounterpart, setKeepCounterpart] = useState(true);
  // Category, link and person only make sense for the type they were read with.
  const sameType = type === (initial.type ?? 'expense');
  const linkId = sameType ? (initial.linkId ?? null) : null;
  const counterpart = sameType ? (initial.nicknameCounterpart ?? null) : null;
  const unread = (field: UnreadField) => initial.unread?.includes(field) ?? false;
  const optional = (field: UnreadField) => (unread(field) ? '' : ' (opcional)');
  const hint = (field: UnreadField) => unread(field) && <p className="m-0 text-[15px] text-muted">Não entendi na mensagem. Preencha para salvar.</p>;

  async function save(e: FormEvent<HTMLFormElement>, confirmAnyway = false) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim() || null;
    setSending(true);
    setError(null);
    setDuplicate(null);
    const r = await requestJson<{ transaction_id: string; summary: string; effects: string[]; suspicions: string[]; repeated?: boolean }>(send, '/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: key.current, confirm_anyway: confirmAnyway, type: text('type'), amount_text: String(f.get('amount') ?? ''),
        description: String(f.get('description') ?? ''), date_text: text('date'), payment_method_id: text('paymentMethod'), destination_id: null, installments_text: text('installments'),
        interest_text: text('interest'), category: sameType ? (categories === undefined ? (initial.category ?? null) : category) : null, reversed_transaction_id: null,
        link_id: keepLink ? linkId : null, nickname_counterpart: keepCounterpart ? counterpart : null,
        ...(replacesProposalId !== undefined && { replaces_proposal_id: replacesProposalId }),
        ...(replacesTransactionId !== undefined && { replaces_transaction_id: replacesTransactionId }),
      }),
    });
    const { body } = r;
    setSending(false);
    if (r.status === 201 || r.status === 200) {
      // A retry of a request whose response was lost: the server kept the first version and sends no summary.
      const summary = body.repeated ? ALREADY_SAVED : `${body.summary ?? ''}`;
      const saved = { transactionId: body.transaction_id ?? '', summary, effects: body.effects ?? [], repeated: body.repeated === true };
      setCreated(saved);
      setUndone(false);
      key.current = crypto.randomUUID();
      onSaved?.(saved);
      onChange?.();
    } else if (r.status === 409 && body.suspicions) setDuplicate(body.suspicions);
    else setError(body.error?.message ?? 'Não deu para salvar agora.');
  }

  async function undo() {
    if (!created) return;
    const r = await requestJson(send, `/api/transactions/${created.transactionId}/undo`, { method: 'POST' });
    if (r.ok) {
      setUndone(true);
      onChange?.();
    } else setError(r.body.error?.message ?? 'Não deu para desfazer agora.');
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
      <h2 id={`${id}-title`} className={TITLE_SECAO}>{title}</h2>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-2">
        <label htmlFor={`${id}-type`} className={LABEL}>Tipo</label>
        <select id={`${id}-type`} className={FIELD} name="type" value={type} onChange={(e) => setType(e.target.value as 'expense' | 'income')}>
          <option value="expense">Gasto</option>
          <option value="income">Entrada</option>
        </select>
        <label htmlFor={`${id}-amount`} className={LABEL}>Valor</label>
        <input id={`${id}-amount`} className={FIELD} name="amount" inputMode="decimal" placeholder="84,90" defaultValue={initial.amountText} required />
        <label htmlFor={`${id}-description`} className={LABEL}>O que foi</label>
        <input id={`${id}-description`} className={FIELD} name="description" defaultValue={initial.description} required />
        {categories !== undefined && type === 'expense' && counterpart === null && <CategoryField options={categories} value={category} onChange={setCategory} />}
        <label htmlFor={`${id}-paymentMethod`} className={LABEL}>Conta ou cartão</label>
        <select id={`${id}-paymentMethod`} className={FIELD} name="paymentMethod" defaultValue={paymentMethods.find((m) => m.id === initial.paymentMethodId)?.id ?? ''}>
          <option value="" disabled>Escolha…</option>
          {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <label htmlFor={`${id}-date`} className={LABEL}>Quando{optional('date')}</label>
        <input id={`${id}-date`} className={FIELD} name="date" placeholder="hoje, ontem ou 28/12" defaultValue={initial.dateText} required={unread('date')} />
        {hint('date')}
        <label htmlFor={`${id}-installments`} className={LABEL}>Parcelas{optional('installments')}</label>
        <input id={`${id}-installments`} className={FIELD} name="installments" placeholder="10x" defaultValue={initial.installmentsText} required={unread('installments')} />
        {hint('installments')}
        <label htmlFor={`${id}-interest`} className={LABEL}>Juros{optional('interest')}</label>
        <input id={`${id}-interest`} className={FIELD} name="interest" placeholder="2% ao mês" defaultValue={initial.interestText} required={unread('interest')} />
        {hint('interest')}
        {linkId !== null && (
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={keepLink} onChange={(e) => setKeepLink(e.target.checked)} />Manter ligado ao cadastro
          </label>
        )}
        {counterpart !== null && (
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={keepCounterpart} onChange={(e) => setKeepCounterpart(e.target.checked)} />Anotar que {counterpart} te deve
          </label>
        )}
        <Button type="submit" className="mt-2 h-[52px] text-lg" disabled={sending}>Salvar</Button>
        {duplicate && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-sky px-4 py-3">
            <p className="m-0">Parece que isso já foi lançado: {duplicate.join(' ')}</p>
            <Button type="button" onClick={(ev) => void save({ preventDefault: () => undefined, currentTarget: ev.currentTarget.form } as unknown as FormEvent<HTMLFormElement>, true)}>
              Lançar mesmo assim
            </Button>
          </div>
        )}
        {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3">{error}</p>}
      </form>
      {created && !undone && (
        <div role="status" className="flex flex-col gap-1 rounded-2xl bg-sky p-4">
          <p className="m-0 font-bold">{created.repeated ? created.summary : `Salvei: ${created.summary}`}</p>
          {created.effects.map((ef) => <p key={ef} className="m-0 text-[15px] text-muted">{ef}</p>)}
          {/* Undoing a correction would not bring the old transaction back. */}
          {replacesTransactionId === undefined && <button type="button" onClick={() => void undo()} className={BUTTON_TEXT}>Desfazer</button>}
        </div>
      )}
      {undone && <p role="status" className="text-muted">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
    </section>
  );
}
