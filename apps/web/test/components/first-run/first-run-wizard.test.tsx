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

const empty: FirstRun = { accounts: [], incomes: [], debts: [], bills: [], settlement: null, initialStep: 'incomes' };
const account = { id: 'cc', name: 'Conta principal', balance: null };
const show = (data: Partial<FirstRun>) => render(<FirstRunWizard data={{ ...empty, ...data }} today="2027-01-05" send={fakeSend().send} />);

beforeEach(() => refresh.mockClear());

describe('FirstRunWizard', () => {
  it('without an account there is no way forward, only "Terminar depois"', () => {
    show({});
    expect(screen.getByRole('heading', { name: 'Quanto entra?' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continuar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terminar depois' })).toHaveAttribute('href', '/accounts');
  });
  it('walks the steps, moving the focus to the new title', async () => {
    const user = userEvent.setup();
    show({ accounts: [account], incomes: [{ id: 'r', label: 'Renda fixa', detail: 'R$ 1,00', removal: 'income' }] });
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'O que você deve?' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Não tenho dívidas' }));
    expect(screen.getByRole('form', { name: 'Nova conta a pagar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Não tenho contas fixas' }));
    expect(screen.getByText('Falta o saldo de Conta principal para desenhar o mapa.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver como estou agora' })).not.toBeInTheDocument();
  });
  it('after the balance, asks what it already had', () => {
    const day = civilDate('2027-01-05');
    const settlement = { balanceDate: day, needsAnswer: true, outdatedBalances: [], items: [{ id: 'b', type: 'bill' as const, description: 'Aluguel', amount: cents(100), date: day, settledOn: day, accountId: 'cc' }] };
    show({ accounts: [{ ...account, balance: cents(0) }], initialStep: 'savings', settlement });
    expect(screen.getByRole('checkbox', { name: /Aluguel/ })).toBeInTheDocument();
  });
  it('with every balance reported, leads to Agora', () => {
    show({ accounts: [{ ...account, balance: cents(0) }], initialStep: 'savings' });
    expect(screen.getByRole('link', { name: 'Ver como estou agora' })).toHaveAttribute('href', '/now');
  });
  it('reloads the data after a removal', async () => {
    show({ accounts: [account], incomes: [{ id: 'r', label: 'Renda fixa', detail: 'R$ 1,00', removal: 'income' }] });
    await userEvent.click(screen.getByRole('button', { name: 'Remover Renda fixa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar remoção de Renda fixa' }));
    expect(refresh).toHaveBeenCalledOnce();
  });
});
