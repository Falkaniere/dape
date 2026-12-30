'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { FormError, FormField, SelectField } from '../first-run/form-field';

const DAY = { type: 'number', inputMode: 'numeric', min: 1, max: 31 } as const;

function savedMessage(moved: number, late: string[]): string {
  if (moved === 0) return 'Dias corrigidos. Nenhuma compra mudou de fatura.';
  const overdue = late.map((month) => ` A fatura de ${month} já venceu e está sem pagamento anotado. Se você já pagou, anote o pagamento aqui em Contas.`).join('');
  return `Dias corrigidos. ${moved === 1 ? '1 compra mudou' : `${moved} compras mudaram`} de fatura.${overdue}`;
}

/** Corrects the closing and due days of a card, also after it has purchases. */
export function CardDaysForm({ cards, onChange, send }: { cards: Bills['cards']; onChange: () => void; send: typeof fetch }) {
  const [cardId, setCardId] = useState(cards[0]?.id ?? '');
  const [state, setState] = useState<{ sending: boolean; error: string | null; saved: string | null }>({ sending: false, error: null, saved: null });
  const card = cards.find((c) => c.id === cardId);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.sending) return;
    const form = new FormData(e.currentTarget);
    setState({ sending: true, error: null, saved: null });
    const r = await requestJson<{ moved: number; late: string[] }>(send, '/api/cards/days', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_id: cardId, closing_day: Number(form.get('correct-closing-day')), due_day: Number(form.get('correct-due-day')) }),
    });
    setState({ sending: false, error: r.ok ? null : (r.body.error?.message ?? 'Não deu para salvar agora. Tente de novo.'), saved: r.ok ? savedMessage(r.body.moved ?? 0, r.body.late ?? []) : null });
    if (r.ok) onChange();
  }

  if (card === undefined) return null;
  return (
    <form onSubmit={(e) => void save(e)} aria-label="Corrigir os dias do cartão" className="flex flex-col gap-3 rounded-2xl bg-white p-4">
      {cards.length > 1 && (
        <SelectField id="correct-card" label="Cartão" value={cardId} onChange={(id) => { setCardId(id); setState({ sending: false, error: null, saved: null }); }}>
          {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
      )}
      <div key={`${card.id}-${card.closingDay}-${card.dueDay}`} className="grid grid-cols-2 gap-3">
        <FormField id="correct-closing-day" label="Fecha no dia" {...DAY} defaultValue={card.closingDay} />
        <FormField id="correct-due-day" label="Vence no dia" {...DAY} defaultValue={card.dueDay} />
      </div>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">
        As compras vão para a fatura certa pela data de cada uma. As faturas pagas e as compras lidas de uma fatura do banco ficam como estão. Nenhum valor muda.
      </p>
      <Button type="submit" className="h-12" disabled={state.sending}>Corrigir</Button>
      {state.saved !== null && <p role="status" className="m-0 font-bold text-green">{state.saved}</p>}
      <FormError message={state.error} />
    </form>
  );
}
