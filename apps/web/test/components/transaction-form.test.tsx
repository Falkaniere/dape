// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
});
