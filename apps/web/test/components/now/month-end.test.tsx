// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, referenceMonth } from '@dape/core';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { MonthEnd } from '@/components/now/month-end';

const highlight = { type: 'month_end' as const, referenceMonth: referenceMonth('2027-01'), endBalance: cents(81500), estimate: cents(0), withoutIncome: false };

describe('MonthEnd', () => {
  it('says that no income was counted, and where to inform it', () => {
    render(<MonthEnd highlight={{ ...highlight, withoutIncome: true }} onAddCard={() => undefined} />);
    expect(screen.getByText(/Sem contar renda: você não informou nenhuma/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Informar renda' })).toHaveAttribute('href', '/first-run?step=incomes&from=now');
  });
  it('answers with how the month ends; a card can be added', async () => {
    const onAddCard = vi.fn();
    render(<MonthEnd highlight={highlight} onAddCard={onAddCard} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Janeiro termina com R$ 815');
    expect(screen.queryByText(/Estimativa/)).not.toBeInTheDocument();
    expect(screen.queryByText('Vai faltar dinheiro')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar cartão' }));
    expect(onAddCard).toHaveBeenCalledOnce();
  });
  it('a negative end is said in words, not only in red, and the estimate is declared', () => {
    render(<MonthEnd highlight={{ ...highlight, endBalance: cents(-50000), estimate: cents(18000) }} onAddCard={() => undefined} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Janeiro termina em −R$ 500');
    expect(screen.getByText('Vai faltar dinheiro')).toBeInTheDocument();
    expect(screen.getByText(/^Estimativa: já desconta R\$ 180/)).toBeInTheDocument();
  });
});
