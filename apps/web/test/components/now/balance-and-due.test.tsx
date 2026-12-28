// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { civilDate } from '@dape/core';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { BalanceAndDue } from '@/components/now/balance-and-due';
import { getNow } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const now = getNow(nowSnapshot, TODAY);

describe('BalanceAndDue', () => {
  it('leads to the money and to the bills', () => {
    render(<BalanceAndDue balance={now.balance} nextDue={now.nextDue} />);
    expect(screen.getByRole('link', { name: 'Saldo hoje R$ 1.245' })).toHaveAttribute('href', '/reserve');
    expect(screen.getByRole('link', { name: 'Próxima conta, sex 15 Luz R$ 245' })).toHaveAttribute('href', '/accounts');
  });
  it('an overdue bill says so, and a negative balance is not only a color', () => {
    render(<BalanceAndDue balance={reais(-50)} nextDue={{ kind: 'bill', description: 'Luz', amount: reais(245), due: civilDate('2027-01-08'), daysLeft: -5 }} />);
    expect(screen.getByRole('link', { name: 'Conta vencida, sex 8 Luz R$ 245' })).toBeInTheDocument();
    expect(screen.getByText('−R$ 50').className).toMatch(/text-alert/);
  });
  it('a statement is not in Contas: once overdue, leads to updating the balance, which asks about it', () => {
    const statement = { kind: 'statement' as const, description: 'Fatura Nubank', amount: reais(100), due: civilDate('2027-01-12'), daysLeft: -1 };
    const { rerender } = render(<BalanceAndDue balance={reais(1)} nextDue={statement} />);
    expect(screen.getByRole('link', { name: 'Fatura vencida, ter 12 Fatura Nubank R$ 100 Já pagou? Atualize seu saldo' })).toHaveAttribute('href', '/reserve');
    rerender(<BalanceAndDue balance={reais(1)} nextDue={{ ...statement, daysLeft: 2 }} />);
    expect(screen.getByText('Próxima fatura, ter 12')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
