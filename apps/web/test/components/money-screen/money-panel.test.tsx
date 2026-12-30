// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents } from '@dape/core';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a> }));
import { MoneyPanel } from '@/components/money-screen/money-panel';
import { moneyView } from '../../fixtures/money-view';
import { TODAY } from '../../fixtures/now-snapshot';
import { fakeSend } from '../first-run/support';

const show = (over: Parameters<typeof moneyView>[0] = {}, send = fakeSend().send) => render(<MoneyPanel money={moneyView(over)} today={TODAY} send={send} />);

beforeEach(() => {
  refresh.mockClear();
  HTMLDialogElement.prototype.showModal = function open() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; this.dispatchEvent(new Event('close')); };
});

describe('MoneyPanel', () => {
  it('opens the sheet to use the reserve', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Usar ou guardar na reserva' }));
    expect(screen.getByRole('dialog', { name: 'Usar ou guardar na reserva' })).toHaveTextContent('Reserva fica com');
  });
  it('shows the numbers of the approved screen', () => {
    const { container } = show();
    expect(screen.getByRole('link', { name: 'Voltar para Agora' })).toHaveAttribute('href', '/now');
    expect(screen.getByRole('heading', { level: 2, name: 'R$ 1.245 na conta hoje' })).toBeInTheDocument();
    expect(container).toHaveTextContent('Depois de pagar Luz e Internet, janeiro termina com R$ 815.');
    expect(screen.getByRole('list', { name: 'Contas' })).toHaveTextContent('Conta Itaú Atualizado hoje por você R$ 1.245');
    expect(container).toHaveTextContent('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.');
    expect(container).not.toHaveTextContent('Estimativa');
    expect(container.textContent).not.toMatch(/caixa|posição/i);
  });

  it('marks the estimate, and says which account is outside the daily balance', () => {
    const { accounts, monthEnd } = moneyView();
    const { container } = show({ monthEnd: { ...monthEnd!, after: null, estimate: cents(18000) }, accounts: [...accounts, { ...accounts[0]!, id: 'x', name: 'Poupança', inCash: false }] });
    expect(container).toHaveTextContent('Estimativa: já desconta R$ 180 que você ainda deve gastar, pelo ritmo dos últimos meses.');
    expect(container).toHaveTextContent('Poupança Atualizado hoje por você. Fora do saldo do dia a dia');
  });

  it('red is only for a negative balance', () => {
    const { container } = show({ balance: cents(-100) });
    expect(container.querySelector('.text-alert')).toHaveTextContent('−R$ 1 na conta hoje');
  });

  it('updates the balance of the chosen account and says it was done', async () => {
    const { send, calls } = fakeSend();
    const user = userEvent.setup();
    show({}, send);
    await user.click(screen.getByRole('button', { name: 'Atualizar saldo' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Atualizar saldo' }));
    await user.selectOptions(sheet.getByLabelText('Qual conta'), 'Reserva');
    await user.type(sheet.getByLabelText('Saldo de hoje de Reserva'), '2.500');
    await user.click(sheet.getByRole('button', { name: 'Informar saldo' }));
    expect(sheet.getByText('Tirar R$ 500 da reserva?')).toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: 'Tirar da reserva' }));
    expect(calls()).toMatchObject([{ body: { account_id: 'reserve' } }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saldo atualizado.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it('adds an account', async () => {
    const { send, calls } = fakeSend();
    const user = userEvent.setup();
    show({}, send);
    await user.click(screen.getByRole('button', { name: 'Adicionar conta' }));
    await user.type(screen.getByLabelText('Nome da conta'), 'Nubank');
    await user.click(screen.getByRole('button', { name: 'Salvar conta' }));
    expect(calls()).toMatchObject([{ url: '/api/registry/accounts' }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Conta adicionada. Informe o saldo dela em “Atualizar saldo”.');
  });

  it('without any account there is no balance to update', () => {
    show({ balance: null, monthEnd: null, accounts: [], reserve: { accounts: [], saved: null, goal: null } });
    expect(screen.queryByRole('button', { name: 'Atualizar saldo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Adicionar conta' })).toBeEnabled();
  });
});
