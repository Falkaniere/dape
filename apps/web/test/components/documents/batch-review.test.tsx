// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BatchReview } from '@/components/documents/batch-review';
import type { BatchForReview } from '@/components/documents/batch-review';

const batch = (over: Partial<BatchForReview> = {}): BatchForReview => ({
  batchId: 'l1',
  reconciliation: { type: 'reconciled', total: 'R$ 294,40' },
  warnings: ['Documento lido em 2 faixas de páginas.'],
  items: [
    { proposalId: 'p1', status: 'pending', summary: 'R$ 200,00 · POSTO · 22/02', effects: [], missing: [], duplicateSuspicions: [], checkedByDefault: true },
    { proposalId: 'p2', status: 'pending', summary: 'R$ 84,90 · MERCADO · 20/02', effects: [], missing: [], duplicateSuspicions: ['Parece com "Mercado manual" de R$ 84,90 em 20/02/2027.'], checkedByDefault: false },
    { proposalId: 'p3', status: 'needs_data', summary: 'UBER', effects: [], missing: [{ field: 'amount', question: 'Preciso do valor exato. Qual é, certinho?' }], duplicateSuspicions: [], checkedByDefault: false },
  ],
  ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('RevisaoLote', () => {
  it('duplicate and incomplete line start unchecked; the incomplete one cannot be checked', () => {
    render(<BatchReview batch={batch()} />);
    expect(screen.getByRole('checkbox', { name: /POSTO/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /MERCADO/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /UBER/ })).toBeDisabled();
    expect(screen.getByText(/Parece com "Mercado manual"/)).toBeInTheDocument();
    expect(screen.getByText(/Preciso do valor exato/)).toBeInTheDocument();
  });

  it('shows the reconciliation: it matches, or the warning with the difference coming from the server', () => {
    const a = render(<BatchReview batch={batch()} />);
    expect(screen.getByRole('status')).toHaveTextContent('fecha com o total do documento (R$ 294,40)');
    a.unmount();
    render(<BatchReview batch={batch({ reconciliation: { type: 'difference', total: 'R$ 300,00', sum: 'R$ 284,90', difference: 'R$ 15,10', warning: 'A soma das linhas não fecha com o total do documento: faltam ou sobram R$ 15,10.' } })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('R$ 15,10');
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
    expect(JSON.parse(init.body as string)).toEqual({ mode: 'selected', ids: ['p1', 'p2'], acknowledged_duplicates: ['p2'] });
    expect(await screen.findByRole('status')).toHaveTextContent('2 lançamento(s) anotado(s) e 1 descartado(s).');
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    expect(onDecide).toHaveBeenCalledWith({ confirmed: 2, discarded: 1 });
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
    const flagged = { ...p1!, checkedByDefault: false, duplicateSuspicions: ['Parece com um lançamento que já existe.'] };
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

  it('server errors become an alert and the buttons stay available', async () => {
    let calls = 0;
    const send = vi.fn<typeof fetch>(async () => (++calls === 2 ? json(200, { confirmed: 0, discarded: 3 }) : json(500, { error: { message: 'Tente de novo.' } })));
    const user = userEvent.setup();
    render(<BatchReview batch={batch({ reconciliation: { type: 'without_total' } })} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo.');
    await user.click(screen.getByRole('button', { name: 'Descartar todos' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tente de novo.');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled();
  });
});
