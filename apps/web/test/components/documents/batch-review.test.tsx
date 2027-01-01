// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BatchReview } from '@/components/documents/batch-review';
import type { BatchForReview } from '@/components/documents/batch-review';
import { cents, civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { reviewBatch, reviewItem } from '../../fixtures/review-batch';

const batch = (over: Partial<BatchForReview> = {}): BatchForReview => reviewBatch({
  documentTotal: null,
  warnings: ['Documento lido em 2 faixas de páginas.'],
  items: [
    reviewItem({ description: 'POSTO', amount: cents(20000) }),
    reviewItem({ proposalId: 'p2', description: 'MERCADO', amount: cents(8490), duplicate: { type: 'recorded', recordedAs: 't1|', similar: { description: 'Mercado manual', date: civilDate('2026-12-18') } }, checkedByDefault: false }),
    reviewItem({ proposalId: 'p3', status: 'needs_data', description: 'UBER', amount: null, missing: [{ field: 'amount', question: 'Qual é o valor?' }], checkedByDefault: false }),
  ],
  ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('BatchReview', () => {
  it('a line bought for someone else is sent with their name, stays in the total and can be taken back', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 1, discarded: 2, discrepancy: null }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} />);
    expect(screen.getByText('Desmarque só o que estiver repetido. Se a compra é de outra pessoa, diga de quem: você ainda deve ao banco.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'De outra pessoa: POSTO' }));
    await user.type(screen.getByLabelText('De quem é?'), '  seu irmão ');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('De outra pessoa: seu irmão. Entra no total da fatura, não nos seus gastos.')).toBeInTheDocument();
    expect(screen.getByText('inclui R$ 200,00 de outras pessoas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anotar 1 lançamento' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toMatchObject({ ids: ['p1'], third_parties: [{ proposal_id: 'p1', nickname: 'seu irmão' }] });
  });

  it('does not record while a name is typed and not saved: the purchase would count as the user\'s', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 1, discarded: 2, discrepancy: null }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'De outra pessoa: POSTO' }));
    await user.type(screen.getByLabelText('De quem é?'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Anotar 1 lançamento' }));
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Salve ou apague o nome de quem é a compra.');
    expect(screen.getByLabelText('De quem é?')).toHaveFocus();
  });

  it('sends only the categories the user changed, of the checked lines', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 1, discarded: 2, discrepancy: null }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch({ items: [reviewItem({ description: 'POSTO', category: 'lazer' }), reviewItem({ proposalId: 'p2', description: 'PADARIA', category: 'restaurantes' })] })} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Trocar categoria de POSTO: Lazer' }));
    await user.selectOptions(screen.getByLabelText('Categoria de POSTO'), 'transporte');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Trocar categoria de POSTO: Transporte' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toMatchObject({ ids: ['p1', 'p2'], categories: [{ proposal_id: 'p1', category: 'transporte' }] });
  });

  it('"É minha" takes the name back', async () => {
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} />);
    await user.click(screen.getByRole('button', { name: 'De outra pessoa: POSTO' }));
    await user.type(screen.getByLabelText('De quem é?'), 'Bia{Enter}');
    await user.click(screen.getByRole('button', { name: 'É minha: POSTO' }));
    expect(screen.queryByText(/de outras pessoas/)).toBeNull();
    expect(screen.getByRole('button', { name: 'De outra pessoa: POSTO' })).toBeInTheDocument();
  });

  it('duplicate and incomplete line start unchecked; the incomplete one cannot be checked', () => {
    render(<BatchReview batch={batch()} />);
    expect(screen.getByRole('checkbox', { name: /POSTO/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /MERCADO/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /UBER/ })).toBeDisabled();
    expect(screen.getByText(/parece com “Mercado manual”/)).toBeInTheDocument();
    expect(screen.getByText('Falta: Qual é o valor?')).toBeInTheDocument();
  });

  it('brief: the difference follows what is checked, and leaving it pending records the checked lines', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 4, discarded: 1, discrepancy: 4700 }));
    const user = userEvent.setup();
    render(<BatchReview batch={reviewBatch()} send={send} />);
    expect(screen.getByRole('heading', { name: 'Li 5 linhas da fatura de dezembro' })).toBeInTheDocument();
    expect(screen.getByText('Pendência de R$ 47,00.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Possível repetição/ }));
    expect(screen.getByText('Pendência de R$ 28,50.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Possível repetição/ }));
    expect(screen.queryByRole('button', { name: /^Anotar \d+ lançamento/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Anotar 4 e deixar uma pendência de R$ 47' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ mode: 'selected', ids: ['p1', 'p2', 'p3', 'p5'], acknowledged_duplicates: [], registry_answers: [] });
    expect(await screen.findByRole('status')).toHaveTextContent('4 lançamentos anotados e 1 linha fora. Ficou uma pendência de R$ 47,00, que aparece em Gastos até ser resolvida.');
  });

  it('"Revisar as linhas" shows every line and goes to the list, recording nothing', async () => {
    const send = vi.fn<typeof fetch>();
    const items = Array.from({ length: 44 }, (_, i) => reviewItem({ proposalId: `p${i}`, description: `Compra ${i}` }));
    const user = userEvent.setup();
    render(<BatchReview batch={reviewBatch({ items })} send={send} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Mostrar as outras 39 linhas' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Revisar as linhas' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(44);
    expect(screen.getByRole('list', { name: 'Linhas do documento' })).toHaveFocus();
    expect(send).not.toHaveBeenCalled();
  });

  it('a duplicate of what the app already has explains the total instead of being a difference', () => {
    render(<BatchReview batch={batch({ documentTotal: cents(28490) })} />);
    expect(screen.getByText('Repetidas que já estão no app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
  });

  it('the main button counts the checked lines and sends only them; the unchecked ones are announced', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 2, discarded: 1 }));
    const onDecide = vi.fn();
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} onDecide={onDecide} />);
    expect(screen.getByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
    expect(screen.getByText('2 linhas desmarcadas não serão anotadas.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /MERCADO/ }));
    expect(screen.getByText('1 linha desmarcada não será anotada.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/batches/l1/decide');
    expect(JSON.parse(init.body as string)).toEqual({ mode: 'selected', ids: ['p1', 'p2'], acknowledged_duplicates: ['p2'], registry_answers: [] });
    expect(await screen.findByRole('status')).toHaveTextContent('2 lançamentos anotados e 1 linha fora.');
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    expect(onDecide).toHaveBeenCalledWith({ confirmed: 2, discarded: 1, discrepancy: null });
  });

  it('with nothing checked the main button is disabled, so it can never discard everything', () => {
    render(<BatchReview batch={batch({ items: batch().items.slice(1) })} />);
    expect(screen.getByRole('button', { name: 'Anotar 0 lançamentos' })).toBeDisabled();
  });

  it('"Descartar todos" can be undone: the review comes back with what the server returns', async () => {
    const send = vi.fn<typeof fetch>(async (url) => String(url).endsWith('/reopen')
      ? json(200, { type: 'batch', batchId: 'l1', items: [batch().items[0]] })
      : json(200, { confirmed: 0, discarded: 3 }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ mode: 'discard' });
    expect(await screen.findByRole('status')).toHaveTextContent('Nenhum lançamento foi anotado.');
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
    expect(send.mock.calls[1]?.[0]).toBe('/api/batches/l1/reopen');
  });

  it('a line recorded elsewhere during the review comes back unchecked and flagged; the other choices stay', async () => {
    const [p1, p2, p3] = batch().items;
    const flagged = { ...p1!, checkedByDefault: false, duplicate: { type: 'recorded' as const, recordedAs: 't1|', similar: null } };
    const send = vi.fn<typeof fetch>(async () => json(409, { error: { field: 'duplicates', message: 'Já existem lançamentos parecidos.' }, items: [flagged, p2, p3] }));
    const onDecide = vi.fn();
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} onDecide={onDecide} />);
    await user.click(screen.getByRole('checkbox', { name: /MERCADO/ }));
    await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Já existem lançamentos parecidos.');
    expect(screen.getByRole('checkbox', { name: /POSTO/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /MERCADO/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Anotar 1 lançamento' })).toBeEnabled();
    expect(onDecide).not.toHaveBeenCalled();
  });

  describe('a line that may be something registered', () => {
    const salary = { kind: 'income' as const, id: 'salary', name: 'Salário', reference_month: '2026-12' as ReferenceMonth, amount: cents(300000), due_at: civilDate('2026-12-20') };
    const withSalary = (over = {}) => batch({ items: [reviewItem({ proposalId: 'p1', description: 'TED', registered: salary, ...over }), reviewItem({ proposalId: 'p2', description: 'POSTO' })] });

    it('is not sent without the answer, and the question gets the focus', async () => {
      const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 2, discarded: 0 }));
      const user = userEvent.setup();
      render(<BatchReview batch={withSalary()} send={send} />);
      await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
      expect(screen.getByRole('alert')).toHaveTextContent('Falta responder a pergunta de 1 linha marcada.');
      expect(send).not.toHaveBeenCalled();
      expect(screen.getByRole('radio', { name: 'Sim' })).toHaveFocus();
      await user.click(screen.getByRole('radio', { name: 'Sim' }));
      await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
      expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({
        mode: 'selected', ids: ['p1', 'p2'], acknowledged_duplicates: [], registry_answers: [{ proposal_id: 'p1', registry: { id: 'salary', reference_month: '2026-12' } }],
      });
    });
    it('answered no is recorded apart; unchecked, it asks nothing', async () => {
      const send = vi.fn<typeof fetch>(async () => json(500, {}));
      const user = userEvent.setup();
      render(<BatchReview batch={withSalary()} send={send} />);
      await user.click(screen.getByRole('radio', { name: 'Não' }));
      await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
      const body = () => JSON.parse((send.mock.calls.at(-1)?.[1] as RequestInit).body as string) as { registry_answers: unknown };
      expect(body().registry_answers).toEqual([{ proposal_id: 'p1', registry: 'apart' }]);
      await user.click(screen.getByRole('checkbox', { name: /TED/ }));
      expect(screen.queryByRole('radio')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Anotar 1 lançamento' }));
      expect(body().registry_answers).toEqual([]);
    });
    it('when the server asks again, an answer about something else is forgotten', async () => {
      const other = { ...salary, reference_month: '2027-01' as ReferenceMonth };
      const send = vi.fn<typeof fetch>(async () => json(409, { error: { field: 'registry', message: 'Falta dizer.' }, items: [{ ...withSalary().items[0]!, registered: other }, withSalary().items[1]] }));
      const user = userEvent.setup();
      render(<BatchReview batch={withSalary()} send={send} />);
      await user.click(screen.getByRole('radio', { name: 'Sim' }));
      await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Falta dizer.');
      expect(screen.getByRole('radio', { name: 'Sim' })).not.toBeChecked();
      expect(screen.getByRole('checkbox', { name: /TED/ })).toBeChecked();
    });
  });

  it('"não" stays answered when another line gets the question', async () => {
    const [salary, bonus] = ['salary', 'bonus'].map((id) => ({ kind: 'income' as const, id, name: id, reference_month: '2026-12' as ReferenceMonth, amount: cents(300000), due_at: civilDate('2026-12-20') }));
    const line = (proposalId: string, registered: typeof salary | null) => reviewItem({ proposalId, description: proposalId, registered: registered ?? null });
    const send = vi.fn<typeof fetch>(async () => json(409, { error: { field: 'registry', message: 'Falta dizer.' }, items: [line('p1', bonus), line('p2', salary)] }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch({ items: [line('p1', salary), line('p2', null)] })} send={send} />);
    await user.click(screen.getByRole('radio', { name: 'Não' }));
    await user.click(screen.getByRole('button', { name: 'Anotar 2 lançamentos' }));
    await screen.findByRole('alert');
    expect(screen.getAllByRole('radio', { name: 'Não' }).map((r) => (r as HTMLInputElement).checked)).toEqual([true, false]);
  });

  it('server errors become an alert and the buttons stay available', async () => {
    let calls = 0;
    const send = vi.fn<typeof fetch>(async () => (++calls === 2 ? json(200, { confirmed: 0, discarded: 3 }) : json(500, { error: { message: 'Tente de novo.' } })));
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo.');
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo.');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled();
  });
});
