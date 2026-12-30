'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { requestJson } from '../../client/request-json';
import { TransactionForm } from '../accounts/transaction-form';
import type { CreatedTransaction, PaymentMethodOption } from '../accounts/transaction-form';
import { categoryLabel } from '@/categories';
import type { CategoryOption } from '@/categories';
import type { ProposalCardData } from '@/server/use-cases/ai/proposal-card';
import type { RegistryMatchView } from '@/server/use-cases/proposals/registry-question';
import { dayAndMonth } from '../day-wording';
import { shortBrl } from '../money';
import { CheckIcon, WarningIcon } from '../now/icons';
import { Button } from '../button';
import { RegistryQuestion } from '../registry-question';
import type { RegistryReply } from '../registry-question';
import { BUTTON_CONTORNO, BUTTON_TEXT } from '../styles';
import { CategoryPicker } from './category-picker';
import { fitsInWords, overCeilingInWords } from './proposal-wording';

export type ProposalCardInfo = Omit<ProposalCardData, 'messageId'>;

interface Props {
  card: ProposalCardInfo;
  paymentMethods?: PaymentMethodOption[];
  categoryOptions?: readonly CategoryOption[];
  onChange?: () => void;
  send?: typeof fetch;
}

type State = 'pending' | 'correcting' | 'confirmed' | 'undone' | 'discarded' | 'unavailable';

function initialState(s: ProposalCardInfo['status']): State {
  return s === 'expired' ? 'unavailable' : s;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <><dt className="text-muted">{label}</dt><dd className="m-0 min-w-0 break-words">{children}</dd></>;
}

/** Proposal card (docs/redesign/screens/06-chat-transaction.png): "Está certo" confirms, "Corrigir" opens the form filled in, right here, "Desfazer" appears after confirming. */
export function ProposalCard({ card, paymentMethods = [], categoryOptions, onChange, send = (...a) => fetch(...a) }: Props) {
  const key = useRef(crypto.randomUUID());
  const [state, setState] = useState<State>(initialState(card.status));
  const [transactionId, setTransactionId] = useState(card.transactionId);
  const originalCategory = card.category;
  const [category, setCategory] = useState(originalCategory);
  const [correctedSummary, setCorrectedSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<{ matches: RegistryMatchView[]; anyway: boolean } | null>(null);
  // Opening, closing and saving a correction unmount the focused button: keyboard focus moves to what replaced it.
  const focusTarget = useRef<HTMLElement | null>(null);
  const moveFocus = useRef(false);
  const takeFocus = (element: HTMLElement | null) => { focusTarget.current = element ?? focusTarget.current; };

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    focusTarget.current?.focus();
  }, [state]);

  async function confirm(anyway = false, registry?: RegistryReply) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ transaction_id: string; suspicions: string[]; matches: RegistryMatchView[] }>(send, `/api/proposals/${card.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
      body: JSON.stringify({ confirm_anyway: anyway, ...(category !== originalCategory && { category }), ...(registry !== undefined && { registry }) }),
    });
    const { body } = r;
    setBusy(false);
    setRegistered(r.status === 409 && body.matches ? { matches: body.matches, anyway } : null);
    if (r.status === 201 || r.status === 200) {
      setTransactionId(body.transaction_id ?? null);
      setState('confirmed');
      onChange?.();
    } else if (r.status === 409 && body.suspicions) {
      setError(`Parece que isso já foi lançado: ${body.suspicions.join(' ')}`);
    } else if (!body.matches) setError(body.error?.message ?? 'Não deu para confirmar agora.');
  }

  function corrected(saved: CreatedTransaction) {
    moveFocus.current = true;
    setTransactionId(saved.transactionId);
    setCorrectedSummary(saved.summary);
    setState('confirmed');
    onChange?.();
  }

  function toggleCorrection(open: boolean) {
    setError(null);
    setRegistered(null);
    moveFocus.current = true;
    setState(open ? 'correcting' : 'pending');
  }

  async function undo() {
    if (busy || transactionId === null) return;
    setBusy(true);
    setError(null);
    const r = await requestJson(send, `/api/transactions/${transactionId}/undo`, { method: 'POST' });
    setBusy(false);
    if (r.ok) {
      setState('undone');
      onChange?.();
    } else setError(r.body.error?.message ?? 'Não deu para desfazer agora.');
  }

  const { preview, installments, counterpart } = card;
  const isExpense = card.correction?.type === 'expense';
  const waiting = state === 'pending' || state === 'correcting';
  const fits = preview?.fits ? fitsInWords(preview.fits) : null;
  const over = preview === null ? null : overCeilingInWords(category, preview);
  const said = category === null ? '' : categoryLabel(category);

  return (
    <article
      aria-label={`Proposta: ${card.description}`}
      className={`flex w-full flex-col gap-2 rounded-[20px] bg-white px-3.5 py-4 text-base leading-[1.4] text-plum ${waiting ? 'border-2 border-plum' : 'border border-line'}`}
    >
      {waiting && <p className="m-0 flex items-center gap-1.5 text-[15px] text-muted"><span aria-hidden="true" className="size-3 rounded-full border-2 border-muted" /> Ainda não anotado</p>}
      {correctedSummary !== null ? <p className="m-0">{correctedSummary}</p> : (
        <>
          {card.amount !== null && <p className="m-0 font-heading text-[36px] leading-[1.1] font-extrabold break-words">{card.amount.replace(/,00$/, '')}</p>}
          <dl className="m-0 grid grid-cols-[auto_1fr] items-baseline gap-x-3.5 gap-y-1.5 text-[15px]">
            {card.description !== '' && card.description.toLowerCase() !== said.toLowerCase() && <Row label="O que foi">{card.description}</Row>}
            {isExpense && <Row label="Categoria"><CategoryPicker value={category} disabled={busy} {...(categoryOptions && { options: categoryOptions })} {...(state === 'pending' ? { onChange: setCategory } : {})} /></Row>}
            {counterpart !== null && <Row label="De quem é">{counterpart}. Não entra nos seus gastos.</Row>}
            {card.paymentMethod !== null && <Row label={card.paymentMethod.type === 'card' ? 'Cartão' : 'Conta'}>{card.paymentMethod.name}</Row>}
            {card.date !== null && !card.isToday && <Row label="Quando">{dayAndMonth(card.date)}{waiting ? '' : ` de ${card.date.slice(0, 4)}`}</Row>}
            {installments > 1 && <Row label="Parcelas">{preview === null ? `${installments}x` : `${installments}x de ${shortBrl(preview.installment)}`}</Row>}
            {preview !== null && preview.dueAt !== null && <Row label="Fatura">{installments > 1 ? 'Começa' : 'Entra'} na que vence em {dayAndMonth(preview.dueAt)}</Row>}
          </dl>
          {card.balanceNote !== null && (waiting || state === 'confirmed') && <p className="m-0 text-[15px] leading-[1.35] text-muted">{card.balanceNote}</p>}
          {card.amount === null && <p className="m-0 text-muted">Falta o valor.</p>}
          {waiting && (fits !== null || over !== null) && (
            <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
              {fits !== null && <p className={`m-0 flex items-start gap-1.5 font-bold ${fits.above ? 'text-alert' : ''}`}>{fits.above && <WarningIcon />}<span>{fits.text}</span></p>}
              {over !== null && <p className="m-0 flex items-start gap-1.5 text-alert"><WarningIcon /><span>{over}</span></p>}
            </div>
          )}
        </>
      )}
      {state === 'pending' && registered !== null && <RegistryQuestion matches={registered.matches} busy={busy} onAnswer={(reply) => void confirm(registered.anyway, reply)} />}
      {state === 'pending' && registered === null && (
        <div className="flex gap-2">
          <Button type="button" className="h-12 flex-1 rounded-[10px]" disabled={busy || card.amount === null} onClick={() => void confirm()}>Está certo</Button>
          <button type="button" className={`${BUTTON_CONTORNO} h-12 flex-1`} disabled={busy} onClick={() => toggleCorrection(true)} ref={takeFocus}>Corrigir</button>
        </div>
      )}
      {state === 'correcting' && (
        <div ref={takeFocus} tabIndex={-1} className="flex flex-col gap-2 border-t border-line-light pt-3">
          {card.correction === null
            ? <p className="m-0">Escreva na conversa o que está errado, e eu preparo de novo.</p>
            : <TransactionForm title="Corrigir lançamento" paymentMethods={paymentMethods} initial={{ ...card.correction, category }} replacesProposalId={card.id} onSaved={corrected} send={send} />}
          <button type="button" onClick={() => toggleCorrection(false)} className={BUTTON_TEXT}>Voltar</button>
        </div>
      )}
      {state === 'confirmed' && (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <span role="status" className="flex items-center gap-2 font-bold text-green"><CheckIcon />Anotado.</span>
          <button type="button" disabled={busy} onClick={() => void undo()} className={BUTTON_TEXT} ref={takeFocus}>Desfazer</button>
        </div>
      )}
      {state === 'undone' && <p role="status" className="m-0 text-muted">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
      {state === 'discarded' && <p role="status" className="m-0 text-muted">Você corrigiu ou descartou essa proposta.</p>}
      {state === 'unavailable' && <p role="status" className="m-0 text-muted">Essa proposta não está mais disponível.</p>}
      {error !== null && (
        <div role="alert" className="flex flex-col gap-2">
          <p className="m-0">{error}</p>
          {error.startsWith('Parece') && <Button type="button" onClick={() => void confirm(true)}>Lançar mesmo assim</Button>}
        </div>
      )}
    </article>
  );
}
