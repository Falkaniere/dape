// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewBatch } from '@/components/documents/review-batch';
import type { BatchForReview } from '@/components/documents/review-batch';

const batch = (about: Partial<BatchForReview> = {}): BatchForReview => ({
  batchId: 'l1',
  reconciliation: { type: 'reconciled', total: 'R$ 294,40' },
  notices: ['Documento lido em 2 faixas de páginas.'],
  items: [
    { proposalId: 'p1', status: 'pending', summary: 'R$ 200,00 · POSTO · 22/02', effects: [], missing: [], suspiciousDuplicate: [], markedByDefault: true },
    { proposalId: 'p2', status: 'pending', summary: 'R$ 84,90 · MERCADO · 20/02', effects: [], missing: [], suspiciousDuplicate: ['Parece com "Mercado manual" de R$ 84,90 em 20/02/2027.'], markedByDefault: false },
    { proposalId: 'p3', status: 'data_needs', summary: 'UBER', effects: [], missing: [{ field: 'value', question: 'Preciso do valor exato. Qual é, certinho?' }], suspiciousDuplicate: [], markedByDefault: false },
  ],
  ...about,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('ReviewBatch', () => {
  it('a duplicate and an incomplete line start unchecked; the incomplete one cannot be checked', () => {
    render(<ReviewBatch batch={batch()} />);
    expect(screen.getByRole('checkbox', { name: /POSTO/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /MERCADO/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /UBER/ })).toBeDisabled();
    expect(screen.getByText(/Parece com "Mercado manual"/)).toBeInTheDocument();
    expect(screen.getByText(/Preciso do valor exato/)).toBeInTheDocument();
  });

  it('shows the reconciliation: it matches, or the notice with the difference coming from the server', () => {
    const a = render(<ReviewBatch batch={batch()} />);
    expect(screen.getByRole('status')).toHaveTextContent('fecha com o total do documento (R$ 294,40)');
    a.unmount();
    render(<ReviewBatch batch={batch({ reconciliation: { type: 'difference', total: 'R$ 300,00', sum: 'R$ 284,90', difference: 'R$ 15,10', notice: 'A soma das linhas não fecha com o total do documento: faltam ou sobram R$ 15,10.' } })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('R$ 15,10');
  });

  it('"Confirmar selecionadas" sends only the checked ones; checking the duplicate includes it', async () => {
    const send = vi.fn<typeof fetch>(async () => json(200, { confirmed: 2, discarded: 1 }));
    const toDecide = vi.fn();
    const user = userEvent.setup();
    render(<ReviewBatch batch={batch()} send={send} toDecide={toDecide} />);
    await user.click(screen.getByRole('checkbox', { name: /MERCADO/ }));
    await user.click(screen.getByRole('button', { name: 'Confirmar selecionadas' }));
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/batches/l1/decide');
    expect(JSON.parse(init.body as string)).toEqual({ mode: 'selected', ids: ['p1', 'p2'] });
    expect(await screen.findByRole('status')).toHaveTextContent('2 lançamento(s) anotado(s) e 1 descartado(s).');
    expect(toDecide).toHaveBeenCalledWith({ confirmed: 2, discarded: 1 });
  });

  it('"Confirmar todas" and "Descartar" send the right mode; a server error becomes an alert', async () => {
    const send = vi.fn<typeof fetch>(async () => json(422, { error: { message: 'Escolha confirmar todas, confirmar selecionadas ou descartar.' } }));
    const user = userEvent.setup();
    render(<ReviewBatch batch={batch({ reconciliation: { type: 'without_total' } })} send={send} />);
    await user.click(screen.getByRole('button', { name: 'Confirmar todas' }));
    expect(JSON.parse((send.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({ mode: 'all' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha confirmar');
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(JSON.parse((send.mock.calls[1]?.[1] as RequestInit).body as string)).toEqual({ mode: 'discard' });
  });

  it('with nothing checked, "Confirmar selecionadas" is disabled', () => {
    render(<ReviewBatch batch={batch({ items: [{ proposalId: 'p2', status: 'pending', summary: 'X', effects: [], missing: [], suspiciousDuplicate: ['dup'], markedByDefault: false }] })} />);
    expect(screen.getByRole('button', { name: 'Confirmar selecionadas' })).toBeDisabled();
  });
});
