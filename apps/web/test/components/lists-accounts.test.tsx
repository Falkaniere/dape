// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ListAccountsPayable } from '@/components/accounts/list-accounts-payable';
import { ListInstallments } from '@/components/accounts/list-installments';

describe('ListAccountsPayable', () => {
  it('groups by period with total and items with day and weekday', () => {
    render(<ListAccountsPayable periods={[{ title: 'Até 31 de dezembro', total: 110000 as never, items: [
      { commitmentId: 'a', description: 'Luz e condomínio', value: 31000 as never, due: '2026-12-18' as never, day: 18, weekDay: 'sex' },
    ] }]} />);
    expect(screen.getByRole('heading', { name: 'Até 31 de dezembro' })).toBeInTheDocument();
    expect(screen.getByText('Luz e condomínio').closest('li')).toHaveTextContent('18 sex');
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('R$ 310,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.100,00')).toBeInTheDocument();
  });
  it('without accounts, says there is nothing', () => {
    render(<ListAccountsPayable periods={[]} />);
    expect(screen.getByText('Nada a pagar por enquanto.')).toBeInTheDocument();
  });
});

describe('ListInstallments', () => {
  it('shows the month each installment ends and when none is left', () => {
    render(<ListInstallments installments={{
      title: 'Celular e mais duas', totalMonthly: 74000 as never, monthWithoutInstallments: '2027-07' as never,
      items: [{ entryId: 'c', description: 'Celular', valueInstallment: 19000 as never, remaining: 7, endAt: '2027-06' as never }],
      timeLine: [{ period: '2026-12' as never, active: ['c'] }],
    }} />);
    expect(screen.getByText('Celular e mais duas: R$ 740,00 por mês')).toBeInTheDocument();
    expect(screen.getByText('Em julho de 2027 não sobra nenhuma parcela.')).toBeInTheDocument();
    expect(screen.getByText(/Celular · acaba em junho de 2027/)).toBeInTheDocument();
  });
  it('each installment\'s bar measures the months left on the timeline (up to its end)', () => {
    const timeLine = ['2027-01', '2027-02', '2027-03', '2027-04'].map((c) => ({ period: c as never, active: ['c'] }));
    const { container } = render(<ListInstallments installments={{
      title: 'Celular e mais duas', totalMonthly: 74000 as never, monthWithoutInstallments: '2027-07' as never, timeLine,
      items: [
        { entryId: 'c', description: 'Celular', valueInstallment: 19000 as never, remaining: 1, endAt: '2027-01' as never },
        { entryId: 'e', description: 'Empréstimo', valueInstallment: 31000 as never, remaining: 9, endAt: '2027-09' as never },
      ],
    }} />);
    expect((container.querySelector('[data-bar="c"]') as HTMLElement).style.width).toBe('25%');
    expect((container.querySelector('[data-bar="e"]') as HTMLElement).style.width).toBe('100%');
    expect(screen.getByText('Jan')).toBeInTheDocument();
    expect(screen.getByText('Abr')).toBeInTheDocument();
  });
  it('without installments it renders nothing', () => {
    const { container } = render(<ListInstallments installments={{ title: '', totalMonthly: 0 as never, monthWithoutInstallments: null, items: [], timeLine: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
