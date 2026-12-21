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

  it('"Confirmar selecionadas" sends only the checked ones; checking the duplicate includes it', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 2, discarded: 1 }));
    const onDecide = vi.fn();
    const user = userEvent.setup();
    render(<BatchReview batch={batch()} send={send} onDecide={onDecide} />);
    await user.click(screen.getByRole('checkbox', { name: /MERCADO/ }));
    await user.click(screen.getByRole('button', { name: 'Confirmar selecionadas' }));
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/batches/l1/decide');
    expect(JSON.parse(init.body as string)).toEqual({ mode: 'selected', ids: ['p1', 'p2'] });
    expect(await screen.findByRole('status')).toHaveTextContent('2 lançamento(s) anotado(s) e 1 descartado(s).');
    expect(onDecide).toHaveBeenCalledWith({ confirmed: 2, discarded: 1 });
  });

  it('"Confirmar todas" and "Descartar" send the right mode; a server error becomes an alert', async () => {
    const send = vi.fn<typeof fetch>(async () => json(422, { error: { message: 'Escolha confirmar todas, confirmar selecionadas ou descartar.' } }));
    const user = userEvent.setup();
    render(<BatchReview batch={batch({ reconciliation: { type: 'without_total' } })} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Confirmar todas' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ mode: 'all' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha confirmar');
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(JSON.parse((send.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ mode: 'discard' });
  });

  it('with nothing checked, "Confirmar selecionadas" is disabled', () => {
    render(<BatchReview batch={batch({ items: [{ proposalId: 'p2', status: 'pending', summary: 'X', effects: [], missing: [], duplicateSuspicions: ['dup'], checkedByDefault: false }] })} />);
    expect(screen.getByRole('button', { name: 'Confirmar selecionadas' })).toBeDisabled();
  });
});
