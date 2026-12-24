// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AccountsPayableList } from '@/components/accounts/accounts-payable-list';
import { InstallmentList } from '@/components/accounts/installment-list';

describe('ListaContasAPagar', () => {
  it('groups by period with total and items with day and weekday', () => {
    render(<AccountsPayableList periods={[{ title: 'Até 31 de dezembro', total: 110000 as never, items: [
      { billId: 'a', description: 'Luz e condomínio', amount: 31000 as never, due: '2026-12-18' as never, day: 18, weekDay: 'sex', daysLeft: 2 },
    ] }]} />);
    expect(screen.getByRole('heading', { name: 'Até 31 de dezembro' })).toBeInTheDocument();
    expect(screen.getByText('Luz e condomínio').closest('li')).toHaveTextContent('18 sex');
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('R$ 310,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.100,00')).toBeInTheDocument();
  });
  it('flags only what is due within three days', () => {
    const item = (billId: string, daysLeft: number) => ({ billId, description: billId, amount: 100 as never, due: '2026-12-18' as never, day: 18, weekDay: 'sex' as const, daysLeft });
    render(<AccountsPayableList periods={[{ title: 'Até 31 de dezembro', total: 400 as never, items: [item('hoje', 0), item('amanhã', 1), item('perto', 3), item('longe', 4), item('atrasada', -1)] }]} />);
    expect(screen.getAllByText(/^vence/).map((e) => e.textContent)).toEqual(['vence hoje', 'vence amanhã', 'vence em 3 dias']);
  });
  it('shows the given action beside the title', () => {
    render(<AccountsPayableList periods={[]} action={<button type="button">Adicionar</button>} />);
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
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
  it('the bar of each installment spans the months left on the timeline (up to its end)', () => {
    const timeline = ['2027-01', '2027-02', '2027-03', '2027-04'].map((c) => ({ referenceMonth: c as never, active: ['c'] }));
    const { container } = render(<InstallmentList installments={{
      title: 'Celular e mais duas', monthlyTotal: 74000 as never, monthWithoutInstallments: '2027-07' as never, timeline,
      items: [
        { transactionId: 'c', description: 'Celular', installmentAmount: 19000 as never, remaining: 1, endAt: '2027-01' as never },
        { transactionId: 'e', description: 'Empréstimo', installmentAmount: 31000 as never, remaining: 9, endAt: '2027-09' as never },
      ],
    }} />);
    expect((container.querySelector('[data-barra="c"]') as HTMLElement).style.width).toBe('25%');
    expect((container.querySelector('[data-barra="e"]') as HTMLElement).style.width).toBe('100%');
    expect(screen.getByText('Jan')).toBeInTheDocument();
    expect(screen.getByText('Abr')).toBeInTheDocument();
  });
  it('with no installments renders nothing', () => {
    const { container } = render(<InstallmentList installments={{ title: '', monthlyTotal: 0 as never, monthWithoutInstallments: null, items: [], timeline: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
