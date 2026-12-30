// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { civilDate } from '@dape/core';
import { TransactionForm } from '@/components/accounts/transaction-form';

const paymentMethods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }, { id: 'k1', name: 'Itaú Visa', type: 'card' as const }];
const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Valor'), '1.800');
  await user.type(screen.getByLabelText('O que foi'), 'TV');
  await user.selectOptions(screen.getByLabelText('Conta ou cartão'), 'k1');
  await user.type(screen.getByLabelText('Parcelas (opcional)'), '10x');
}

beforeEach(() => {
  let n = 0;
  vi.stubGlobal('crypto', { randomUUID: () => `chave-${++n}` });
});

describe('FormularioLancamento', () => {
  it('sends the same input as the AI (raw texts) with the idempotency_key', async () => {
    const send = vi.fn(async () => response(201, { transaction_id: 'L1', summary: 'R$ 1.800,00 em 10x · TV · hoje · Itaú Visa', effects: ['Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.'] }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/transactions');
    expect(JSON.parse(init.body as string)).toMatchObject({
      idempotency_key: 'chave-1', type: 'expense', amount_text: '1.800', description: 'TV', payment_method_id: 'k1', installments_text: '10x', date_text: null,
    });
    expect(await screen.findByText(/Salvei: R\$ 1\.800,00 em 10x/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('two forms on the same screen keep their own labels', () => {
    render(<><TransactionForm paymentMethods={paymentMethods} initial={{ description: 'A' }} /><TransactionForm paymentMethods={paymentMethods} initial={{ description: 'B' }} /></>);
    expect(screen.getAllByLabelText('O que foi').map((f) => (f as HTMLInputElement).value)).toEqual(['A', 'B']);
  });

  it('the button stays disabled while sending: a double click sends once', async () => {
    let release: (r: Response) => void = () => undefined;
    const send = vi.fn(() => new Promise<Response>((r) => { release = r; }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} send={send as never} />);
    await fill(user);
    await user.dblClick(screen.getByRole('button', { name: 'Salvar' }));
    expect(send).toHaveBeenCalledTimes(1);
    release(response(201, { transaction_id: 'L1', summary: 'x', effects: [] }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  it('undo calls the route and the card disappears', async () => {
    const send = vi.fn(async (url: string) => (url === '/api/transactions' ? response(201, { transaction_id: 'L9', summary: 'x', effects: [] }) : response(200, { undone: true })));
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} onChange={onChange} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(send).toHaveBeenLastCalledWith('/api/transactions/L9/undo', { method: 'POST' });
    expect(await screen.findByText(/Desfeito\./)).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('shows the question when data is missing (422)', async () => {
    const send = vi.fn(async () => response(422, { error: { message: 'Preciso do valor exato. Qual é, certinho?' } }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Preciso do valor exato');
  });

  it('a duplicate (409) offers "Lançar mesmo assim" and resends with the confirmation', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(response(409, { suspicions: ['"TV" de R$ 1.800,00 em 04/01/2027.'] }))
      .mockResolvedValueOnce(response(201, { transaction_id: 'L2', summary: 'ok', effects: [] }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Lançar mesmo assim' }));
    expect(JSON.parse((send.mock.calls[1] as [string, RequestInit])[1].body as string).confirm_anyway).toBe(true);
    expect(await screen.findByText(/Salvei: ok/)).toBeInTheDocument();
  });
  it('something already registered (409) asks which one it is, and keeps the earlier "Lançar mesmo assim"', async () => {
    const match = { kind: 'bill', id: 'rent', name: 'Aluguel', reference_month: '2027-01', amount: 80000, due_at: '2027-01-20' };
    const send = vi.fn()
      .mockResolvedValueOnce(response(409, { suspicions: ['"Pix"'] }))
      .mockResolvedValueOnce(response(409, { error: { message: 'x' }, matches: [match] }))
      .mockResolvedValueOnce(response(201, { transaction_id: 'L2', summary: 'ok', effects: [] }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Lançar mesmo assim' }));
    await user.click(await screen.findByRole('button', { name: 'Sim, é esse' }));
    const sent = send.mock.calls.map((c) => JSON.parse((c as [string, RequestInit])[1].body as string) as Record<string, unknown>);
    expect(sent.map((b) => [b['confirm_anyway'], b['registry']])).toEqual([[false, undefined], [true, undefined], [true, { id: 'rent', reference_month: '2027-01' }]]);
    expect(await screen.findByText(/Salvei: ok/)).toBeInTheDocument();
    expect(screen.queryByText(/Você já cadastrou/)).not.toBeInTheDocument();
  });
  it('with the categories, asks for the one of an expense and sends it, also one of the user', async () => {
    const send = vi.fn(async () => response(201, { transaction_id: 'L1', summary: 'x', effects: [] }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} categories={[{ id: 'mercado', label: 'Mercado' }, { id: 'Pet', label: 'Pet' }]} send={send as never} />);
    await fill(user);
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Pet');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(JSON.parse((send.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toMatchObject({ category: 'Pet' });
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Entrada');
    expect(screen.queryByLabelText('Categoria')).toBeNull();
  });
  it('a correction says what it replaces and does not offer an undo that would lose both', async () => {
    const send = vi.fn(async () => response(201, { transaction_id: 'L2', summary: 'x', effects: [] }));
    render(<TransactionForm paymentMethods={paymentMethods} replacesTransactionId="old" initial={{ amountText: '10', description: 'Pão', paymentMethodId: 'c1' }} send={send as never} />);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(JSON.parse((send.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toMatchObject({ replaces_transaction_id: 'old' });
    expect(await screen.findByText(/^Salvei/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });
  it('for an expense, asks for the amount, what it was and the card; the rest waits in "Mais detalhes"', async () => {
    render(<TransactionForm paymentMethods={paymentMethods} categories={[{ id: 'mercado', label: 'Mercado' }]} initial={{ type: 'expense' }} />);
    const details = screen.getByText('Mais detalhes: data, categoria, parcelas').closest('details');
    expect(details).not.toHaveAttribute('open');
    for (const label of ['Tipo', 'Categoria', 'Quando (opcional)', 'Parcelas (opcional)', 'Juros (opcional)']) expect(details).toContainElement(screen.getByLabelText(label));
    for (const label of ['Valor', 'O que foi', 'Conta ou cartão']) expect(details).not.toContainElement(screen.getByLabelText(label));
  });
  it('without knowing the type, keeps it in sight', () => {
    render(<TransactionForm paymentMethods={paymentMethods} />);
    expect(screen.getByText('Mais detalhes: data e parcelas').closest('details')).not.toContainElement(screen.getByLabelText('Tipo'));
  });
  it('opens the details when one of them has to be filled in', () => {
    render(<TransactionForm paymentMethods={paymentMethods} initial={{ type: 'expense', unread: ['date'] }} />);
    expect(screen.getByText(/^Mais detalhes/).closest('details')).toHaveAttribute('open');
  });
  it('says in which statement a purchase of today goes, and nothing when that is not known', async () => {
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} initial={{ type: 'expense', paymentMethodId: 'k1' }} openStatementDueAt={{ k1: civilDate('2027-02-05') }} />);
    const hint = 'Entra na fatura que vence em 5 de fevereiro.';
    expect(screen.getByText(hint)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Quando (opcional)'), 'ontem');
    expect(screen.queryByText(hint)).toBeNull();
    await user.clear(screen.getByLabelText('Quando (opcional)'));
    expect(screen.getByText(hint)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Conta ou cartão'), 'c1');
    expect(screen.queryByText(hint)).toBeNull();
    await user.selectOptions(screen.getByLabelText('Conta ou cartão'), 'k1');
    await user.selectOptions(screen.getByLabelText('Tipo'), 'Entrada');
    expect(screen.queryByText(hint)).toBeNull();
  });
  it('can be cancelled, and closed once it is saved', async () => {
    const onClose = vi.fn();
    const send = vi.fn(async () => response(201, { transaction_id: 'L1', summary: 'x', effects: [] }));
    const user = userEvent.setup();
    render(<TransactionForm paymentMethods={paymentMethods} initial={{ type: 'expense', amountText: '10', description: 'Pão', paymentMethodId: 'c1' }} onClose={onClose} send={send as never} />);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
