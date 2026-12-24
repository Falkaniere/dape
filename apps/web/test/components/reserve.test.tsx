// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
import { WhereIsTheMoney } from '@/components/reserve/where-is-the-money';
import { ReportBalance } from '@/components/reserve/report-balance';
import type { Reserve } from '@/server/use-cases/get-reserve';

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' }));

const reserve: Reserve = {
  accounts: [{ id: 'cc', name: 'Conta corrente', type: 'checking', balance: 191800 as never, inCash: true }, { id: 'res', name: 'Reserva', type: 'reserve', balance: null, inCash: false }],
  reserveTotal: 0 as never, knownReserve: null, reserveEffect: { inPosition: 0 as never, inCash: 0 as never }, currentPosition: null, currentCash: null, goals: [], coveredMonths: 0,
};

describe('WhereIsTheMoney', () => {
  it('shows the core\'s balances and what each account feeds', () => {
    render(<WhereIsTheMoney reserve={reserve} />);
    expect(screen.getByText('R$ 1.918,00')).toBeInTheDocument();
    expect(screen.getByText('Sem saldo informado')).toBeInTheDocument();
    expect(screen.getByText('Entra só na posição, não no caixa.')).toBeInTheDocument();
  });
  it('each account\'s balance is updated in a collapsed "Atualizar saldo" block', () => {
    const { container } = render(<WhereIsTheMoney reserve={reserve} />);
    expect(screen.getAllByText('Atualizar saldo')).toHaveLength(2);
    expect(container.querySelectorAll('details form')).toHaveLength(2);
  });
  it('brings the fixed no-recommendation text', () => {
    render(<WhereIsTheMoney reserve={reserve} />);
    expect(screen.getByText('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.')).toBeInTheDocument();
  });
  it('"Lançar investimento" stays disabled, with "em breve"', () => {
    render(<WhereIsTheMoney reserve={reserve} />);
    expect(screen.getByRole('button', { name: 'Lançar investimento (em breve)' })).toBeDisabled();
  });
});

describe('InformarSaldo', () => {
  it('sends the balance as text to the registry route', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ id: 'x' }), { status: 201 }));
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<ReportBalance accountId="res" accountName="Reserva" send={send as never} onChange={onChange} />);
    await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), '1.000');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/registry/balances');
    expect(JSON.parse(init.body as string)).toEqual({ idempotency_key: 'chave-1', account_id: 'res', amount_text: '1.000', negative: false });
    expect(await screen.findByRole('status')).toHaveTextContent('Saldo atualizado.');
    expect(onChange).toHaveBeenCalled();
  });
  it('shows a friendly error', async () => {
    const send = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Não entendi esse valor.' } }), { status: 422 }));
    const user = userEvent.setup();
    render(<ReportBalance accountId="res" accountName="Reserva" send={send as never} />);
    await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não entendi esse valor.');
  });
});
