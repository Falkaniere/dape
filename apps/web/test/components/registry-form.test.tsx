// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RegistryForm } from '@/components/accounts/registry-form';

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' }));

describe('FormularioCadastro', () => {
  it('card: sends days as numbers and the chosen account', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ id: 'x' }), { status: 201 }));
    const user = userEvent.setup();
    render(<RegistryForm type="cards" accounts={[{ id: 'c1', name: 'Conta Itaú' }]} send={send as never} />);
    await user.type(screen.getByLabelText('Nome do cartão'), 'Itaú Visa');
    await user.type(screen.getByLabelText('Dia que a fatura fecha'), '3');
    await user.type(screen.getByLabelText('Dia que a fatura vence'), '10');
    await user.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/registry/cards');
    expect(JSON.parse(init.body as string)).toEqual({ idempotency_key: 'chave-1', name: 'Itaú Visa', closing_day: 3, due_day: 10, payment_account_id: 'c1' });
    expect(await screen.findByRole('status')).toHaveTextContent('Salvo.');
  });
  it('shows the server\'s friendly message', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'O dia de fechamento precisa estar entre 1 e 31.' } }), { status: 422 }));
    const user = userEvent.setup();
    render(<RegistryForm type="cards" accounts={[{ id: 'c1', name: 'X' }]} send={send as never} />);
    await user.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('entre 1 e 31');
  });
});
