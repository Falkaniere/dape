// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
import { WhereThisMoney } from '@/components/reserve/where-this-money';
import { InformBalance } from '@/components/reserve/inform-balance';
import type { Reserve } from '@/server/use-cases/get-reserve';

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'key-1' }));

const reserve: Reserve = {
  accounts: [{ id: 'cc', name: 'Conta corrente', type: 'checking', balance: 191800 as never, entersInCash: true }, { id: 'res', name: 'Reserva', type: 'reserve', balance: null, entersInCash: false }],
  reserveTotal: 0 as never, reserveEffect: { inPosition: 0 as never, inCash: 0 as never }, positionCurrent: null, cashCurrent: null, goals: [], monthsCovered: 0,
};

describe('WhereThisMoney', () => {
  it('shows the core\'s balances and what each account feeds', () => {
    render(<WhereThisMoney reserve={reserve} />);
    expect(screen.getByText('R$ 1.918,00')).toBeInTheDocument();
    expect(screen.getByText('Sem saldo informado')).toBeInTheDocument();
    expect(screen.getByText('Entra só na posição, não no caixa.')).toBeInTheDocument();
  });
  it('each account\'s balance is updated in a collapsed block "Atualizar saldo"', () => {
    const { container } = render(<WhereThisMoney reserve={reserve} />);
    expect(screen.getAllByText('Atualizar saldo')).toHaveLength(2);
    expect(container.querySelectorAll('details form')).toHaveLength(2);
  });
  it('carries the fixed non-recommendation text', () => {
    render(<WhereThisMoney reserve={reserve} />);
    expect(screen.getByText('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.')).toBeInTheDocument();
  });
  it('"Lançar investimento" stays disabled, with "em breve"', () => {
    render(<WhereThisMoney reserve={reserve} />);
    expect(screen.getByRole('button', { name: 'Lançar investimento (em breve)' })).toBeDisabled();
  });
});

describe('InformBalance', () => {
  it('sends the balance as text to the registries route', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ id: 'x' }), { status: 201 }));
    const toChange = vi.fn();
    const user = userEvent.setup();
    render(<InformBalance accountId="res" accountName="Reserva" send={send as never} toChange={toChange} />);
    await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), '1.000');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/registries/balances');
    expect(JSON.parse(init.body as string)).toEqual({ idempotency_key: 'key-1', account_id: 'res', value_text: '1.000', negative: false });
    expect(await screen.findByRole('status')).toHaveTextContent('Saldo atualizado.');
    expect(toChange).toHaveBeenCalled();
  });
  it('shows a friendly error', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Não entendi esse valor.' } }), { status: 422 }));
    const user = userEvent.setup();
    render(<InformBalance accountId="res" accountName="Reserva" send={send as never} />);
    await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não entendi esse valor.');
  });
});
