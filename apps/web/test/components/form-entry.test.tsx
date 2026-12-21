// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormEntry } from '@/components/accounts/form-entry';

const methods = [{ id: 'c1', name: 'Conta Itaú', type: 'account' as const }, { id: 'k1', name: 'Itaú Visa', type: 'card' as const }];
const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Valor'), '1.800');
  await user.type(screen.getByLabelText('O que foi'), 'TV');
  await user.selectOptions(screen.getByLabelText('Conta ou cartão'), 'k1');
  await user.type(screen.getByLabelText('Parcelas (opcional)'), '10x');
}

beforeEach(() => {
  let n = 0;
  vi.stubGlobal('crypto', { randomUUID: () => `key-${++n}` });
});

describe('FormEntry', () => {
  it('sends the same input as the AI (raw texts) with the idempotency_key', async () => {
    const send = vi.fn(async () => response(201, { entry_id: 'L1', summary: 'R$ 1.800,00 em 10x · TV · hoje · Itaú Visa', effects: ['Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.'] }));
    const user = userEvent.setup();
    render(<FormEntry methods={methods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/entries');
    expect(JSON.parse(init.body as string)).toMatchObject({
      idempotency_key: 'key-1', type: 'expense', value_text: '1.800', description: 'TV', method_id: 'k1', installments_text: '10x', date_text: null,
    });
    expect(await screen.findByText(/Salvei: R\$ 1\.800,00 em 10x/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('the button stays disabled during submission: a double click sends once', async () => {
    let release: (r: Response) => void = () => undefined;
    const send = vi.fn(() => new Promise<Response>((r) => { release = r; }));
    const user = userEvent.setup();
    render(<FormEntry methods={methods} send={send as never} />);
    await fill(user);
    await user.dblClick(screen.getByRole('button', { name: 'Salvar' }));
    expect(send).toHaveBeenCalledTimes(1);
    release(response(201, { entry_id: 'L1', summary: 'x', effects: [] }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  it('undo calls the route and removes the card', async () => {
    const send = vi.fn(async (url: string) => (url === '/api/entries' ? response(201, { entry_id: 'L9', summary: 'x', effects: [] }) : response(200, { undone: true })));
    const toChange = vi.fn();
    const user = userEvent.setup();
    render(<FormEntry methods={methods} toChange={toChange} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }));
    expect(send).toHaveBeenLastCalledWith('/api/entries/L9/undo', { method: 'POST' });
    expect(await screen.findByText(/Desfeito\./)).toBeInTheDocument();
    expect(toChange).toHaveBeenCalledTimes(2);
  });

  it('shows the question when data is missing (422)', async () => {
    const send = vi.fn(async () => response(422, { error: { message: 'Preciso do valor exato. Qual é, certinho?' } }));
    const user = userEvent.setup();
    render(<FormEntry methods={methods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Preciso do valor exato');
  });

  it('a duplicate (409) offers "Lançar mesmo assim" and resubmits with the confirmation', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(response(409, { suspicious: ['"TV" de R$ 1.800,00 em 04/01/2027.'] }))
      .mockResolvedValueOnce(response(201, { entry_id: 'L2', summary: 'ok', effects: [] }));
    const user = userEvent.setup();
    render(<FormEntry methods={methods} send={send as never} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Lançar mesmo assim' }));
    expect(JSON.parse((send.mock.calls[1] as [string, RequestInit])[1].body as string).confirm_anyway).toBe(true);
    expect(await screen.findByText(/Salvei: ok/)).toBeInTheDocument();
  });
});
