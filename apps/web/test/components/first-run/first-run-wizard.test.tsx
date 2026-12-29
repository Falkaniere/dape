// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, civilDate } from '@dape/core';
import type { FirstRun } from '@/server/use-cases/first-run/get-first-run';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { FirstRunWizard } from '@/components/first-run/first-run-wizard';
import { fakeSend } from './support';

const empty: FirstRun = { accounts: [], incomes: [], cards: [], debts: [], bills: [], settlement: null, initialStep: 'incomes' };
const account = { id: 'cc', name: 'Conta principal', balance: null, inCash: true };
const income = { id: 'r', label: 'Renda fixa', detail: 'R$ 1,00', removal: 'income' as const };
const show = (data: Partial<FirstRun>) => render(<FirstRunWizard data={{ ...empty, ...data }} today="2027-01-05" send={fakeSend().send} />);

beforeEach(() => {
  refresh.mockClear();
  vi.stubGlobal('scrollTo', vi.fn());
});

describe('FirstRunWizard', () => {
  it('without an account there is no way forward, only out', () => {
    show({});
    expect(screen.getByRole('heading', { name: 'Quanto entra?' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continuar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terminar depois' })).toHaveAttribute('href', '/accounts');
  });
  it('walks the steps, moving the focus to the new title, and goes back', async () => {
    const user = userEvent.setup();
    show({ accounts: [account], incomes: [income] });
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Seu cartão de crédito' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Não uso cartão de crédito' }));
    expect(screen.getByRole('form', { name: 'Nova conta a pagar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Não tenho contas fixas' }));
    expect(screen.getByText('Falta informar o saldo de Conta principal.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver como estou agora' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terminar depois' })).toHaveAttribute('href', '/now');
    await user.click(screen.getByRole('button', { name: 'Voltar para o passo anterior' }));
    expect(screen.getByRole('heading', { name: 'Quais são as contas fixas?' })).toHaveFocus();
  });
  it('a card already saved is listed and leads on; bills and debts share a step', async () => {
    show({
      accounts: [account], incomes: [income], initialStep: 'card', cards: [{ id: 'k', label: 'Nubank', detail: 'Fecha dia 25, vence dia 5', removal: 'card' }],
      debts: [{ id: 'd', label: 'Banco X', detail: 'R$ 3.000,00 hoje, com juros', removal: 'debt' }],
    });
    expect(screen.getByRole('list', { name: 'Já salvo' })).toHaveTextContent('Fecha dia 25, vence dia 5');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('list', { name: 'Já salvo' })).toHaveTextContent('Banco X');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
  });
  it('after the balance, asks what it already had', () => {
    const day = civilDate('2027-01-05');
    const settlement = { balanceDate: day, needsAnswer: true, outdatedBalances: [], items: [{ id: 'b', type: 'bill' as const, description: 'Aluguel', amount: cents(100), date: day, settledOn: day, accountId: 'cc' }] };
    show({ accounts: [{ ...account, balance: cents(0) }], initialStep: 'savings', settlement });
    expect(screen.getByRole('checkbox', { name: /Aluguel/ })).toBeInTheDocument();
  });
  it('with every balance reported, ends in Agora, which says hello', () => {
    show({ accounts: [{ ...account, balance: cents(0) }], initialStep: 'savings' });
    expect(screen.getByRole('link', { name: 'Ver como estou agora' })).toHaveAttribute('href', '/now?welcome=1');
  });
  it('reloads the data after a removal', async () => {
    show({ accounts: [account], incomes: [income] });
    await userEvent.click(screen.getByRole('button', { name: 'Remover Renda fixa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar remoção de Renda fixa' }));
    expect(refresh).toHaveBeenCalledOnce();
  });
  it('a step opened from another screen goes back there, without the other steps nor the welcome', () => {
    render(<FirstRunWizard data={{ ...empty, accounts: [account], incomes: [income], initialStep: 'bills' }} from={{ href: '/accounts', label: 'Voltar para Contas' }} today="2027-01-05" send={fakeSend().send} />);
    expect(screen.getAllByRole('link', { name: 'Voltar para Contas' }).map((a) => a.getAttribute('href'))).toEqual(['/accounts', '/accounts']);
    expect(screen.queryByText(/Passo 3 de 4/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continuar|Não tenho contas fixas/ })).not.toBeInTheDocument();
    expect(screen.getByRole('group')).toHaveAttribute('open');
  });
  it('never calls the projection "mapa"', () => {
    const { container } = show({ accounts: [{ ...account, balance: null }], initialStep: 'savings' });
    expect(container.textContent).not.toMatch(/mapa/i);
  });
});
