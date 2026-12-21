// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AccountsPayableList } from '@/components/accounts/accounts-payable-list';
import { InstallmentList } from '@/components/accounts/installment-list';

describe('ListaContasAPagar', () => {
  it('groups by period with total and items with day and weekday', () => {
    render(<AccountsPayableList periods={[{ title: 'Até 31 de dezembro', total: 110000 as never, items: [
      { billId: 'a', description: 'Luz e condomínio', amount: 31000 as never, due: '2026-12-18' as never, day: 18, weekDay: 'sex' },
    ] }]} />);
    expect(screen.getByRole('heading', { name: 'Até 31 de dezembro' })).toBeInTheDocument();
    expect(screen.getByText('18 sex · Luz e condomínio')).toBeInTheDocument();
    expect(screen.getByText('R$ 310,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.100,00')).toBeInTheDocument();
  });
  it('with no accounts, says there is nothing', () => {
    render(<AccountsPayableList periods={[]} />);
    expect(screen.getByText('Nada a pagar por enquanto.')).toBeInTheDocument();
  });
});

describe('ListaParcelas', () => {
  it('shows the month each installment ends and when none is left', () => {
    render(<InstallmentList installments={{
      title: 'Celular e mais duas', monthlyTotal: 74000 as never, monthWithoutInstallments: '2027-07' as never,
      items: [{ transactionId: 'c', description: 'Celular', installmentAmount: 19000 as never, remaining: 7, endAt: '2027-06' as never }],
      timeline: [{ referenceMonth: '2026-12' as never, active: ['c'] }],
    }} />);
    expect(screen.getByText('Celular e mais duas: R$ 740,00 por mês')).toBeInTheDocument();
    expect(screen.getByText('Em julho de 2027 não sobra nenhuma parcela.')).toBeInTheDocument();
    expect(screen.getByText(/Celular · acaba em junho de 2027/)).toBeInTheDocument();
  });
  it('with no installments renders nothing', () => {
    const { container } = render(<InstallmentList installments={{ title: '', monthlyTotal: 0 as never, monthWithoutInstallments: null, items: [], timeline: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
