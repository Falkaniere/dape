// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, civilDate } from '@dape/core';
import type { MonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';
import { MonthSettlementCard } from '@/components/settlement/month-settlement-card';
import { fakeSend } from '../first-run/support';

const day = civilDate('2026-12-27');
const settlement: MonthSettlement = {
  balanceDate: day, needsAnswer: true, outdatedBalances: [],
  items: [
    { id: 'rent', type: 'bill', description: 'Aluguel', amount: cents(260000), date: civilDate('2026-12-10'), settledOn: civilDate('2026-12-10'), accountId: 'cc' },
    { id: 'salary', type: 'income', description: 'Renda', amount: cents(850000), date: civilDate('2026-12-30'), settledOn: day, accountId: 'cc' },
  ],
};
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
const recorded = { status: 200, body: { transaction_ids: ['t1', 't2'] } };

describe('MonthSettlementCard', () => {
  it('asks what the balance already had and sends only what was checked', async () => {
    const { send, calls } = fakeSend(recorded);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<MonthSettlementCard settlement={settlement} send={send} onChange={onChange} />);
    expect(screen.getByRole('heading', { name: 'O que já passou pelo seu saldo?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Aluguel, dia 10.*R\$ 2\.600,00/ }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(calls()).toMatchObject([{ url: '/api/map/settlement', body: { ids: ['rent'] } }]);
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Anotado');
  });
  it('says the month of what is late from another one', () => {
    const late = { id: 'nov', type: 'statement' as const, description: 'Fatura Nubank', amount: cents(1), date: civilDate('2026-11-23'), settledOn: civilDate('2026-11-23'), accountId: 'cc' };
    render(<MonthSettlementCard settlement={{ ...settlement, items: [late] }} send={fakeSend(recorded).send} onChange={() => undefined} />);
    expect(screen.getByRole('checkbox', { name: /Fatura Nubank, venceu em 23 de novembro/ })).toBeInTheDocument();
  });
  it('can be undone, even after nothing is left to ask', async () => {
    const { send, calls } = fakeSend(recorded, { status: 200, body: {} });
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<MonthSettlementCard settlement={settlement} send={send} onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: /Aluguel/ }));
    await user.click(screen.getByRole('checkbox', { name: /Renda/ }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    rerender(<MonthSettlementCard settlement={null} send={send} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(calls().slice(1).map((c) => c.url)).toEqual(['/api/transactions/t1/undo', '/api/transactions/t2/undo']);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('saving twice keeps both undoable', async () => {
    const { send, calls } = fakeSend({ status: 200, body: { transaction_ids: ['t1'] } }, { status: 200, body: { transaction_ids: ['t2'] } }, { status: 200, body: {} });
    const user = userEvent.setup();
    render(<MonthSettlementCard settlement={settlement} send={send} onChange={vi.fn()} />);
    for (const name of [/Aluguel/, /Renda/]) {
      await user.click(screen.getByRole('checkbox', { name }));
      await user.click(screen.getByRole('button', { name: 'Salvar' }));
    }
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(calls().slice(2).map((c) => c.url)).toEqual(['/api/transactions/t1/undo', '/api/transactions/t2/undo']);
  });
  it('with balances of different days, asks for the balances of today and nothing else', async () => {
    const { send, calls } = fakeSend();
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<MonthSettlementCard settlement={{ ...settlement, items: [], outdatedBalances: [{ id: 'a', name: 'Poupança' }] }} send={send} onChange={onChange} />);
    expect(screen.getByRole('heading', { name: 'Atualize seus saldos' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Aluguel/ })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Saldo de hoje de Poupança'), '500');
    await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
    expect(calls()).toMatchObject([{ url: '/api/registry/balances', body: { account_id: 'a' } }]);
    expect(onChange).toHaveBeenCalled();
  });
  it('stays folded when nothing was due before the balance', () => {
    const { container } = render(<MonthSettlementCard settlement={{ ...settlement, needsAnswer: false }} send={fakeSend().send} onChange={vi.fn()} />);
    expect(container.querySelector('details')).not.toHaveAttribute('open');
  });
  it('shows nothing without a question, and says when saving failed', async () => {
    const { container, rerender } = render(<MonthSettlementCard settlement={null} send={fakeSend().send} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    const { send } = fakeSend({ status: 409, body: { error: { message: 'Mudou.' } } });
    const user = userEvent.setup();
    rerender(<MonthSettlementCard settlement={settlement} send={send} onChange={vi.fn()} />);
    await user.click(screen.getByRole('checkbox', { name: /Renda/ }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mudou.');
    expect(screen.getByRole('checkbox', { name: /Renda/ })).toBeChecked();
  });
});
