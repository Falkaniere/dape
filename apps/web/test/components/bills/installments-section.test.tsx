// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { addMonths, referenceMonth } from '@dape/core';
import { InstallmentsSection } from '@/components/bills/installments-section';
import { billsView, reais } from '../../fixtures/bills-view';

const january = referenceMonth('2027-01');
const { installments } = billsView;
const bar = (id: string) => document.querySelector<HTMLElement>(`[data-bar="${id}"]`)?.style;

describe('InstallmentsSection', () => {
  it('leads with the relief and shows each plan and each stretch of months', () => {
    render(<InstallmentsSection installments={installments} today={january} />);
    expect(screen.getByRole('heading', { name: 'Em junho caem R$ 848 por mês' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Geladeira R$ 412 por mês');
    expect(screen.getAllByRole('row').map((r) => r.textContent)).toEqual(['MesesParcelas por mês', 'Fevereiro a maioR$ 1.128', 'Junho a agostoR$ 280', 'A partir de setembronenhuma']);
    // February to September: 8 months
    expect(bar('Geladeira')).toMatchObject({ width: '50%', marginLeft: '0%' });
    expect(bar('Curso')).toMatchObject({ width: '87.5%' });
  });
  it('a plan that starts later starts later in the axis, and a long one stops at 12 months', () => {
    const [plan] = installments.plans as [(typeof installments.plans)[number]];
    const byMonth = Array.from({ length: 30 }, (_, i) => ({ referenceMonth: addMonths(january, i), amount: reais(100) }));
    const long = { ...plan, transactionId: 'long', remaining: 30, endsAt: referenceMonth('2029-06') };
    const later = { ...plan, transactionId: 'later', remaining: 3, endsAt: referenceMonth('2027-06') };
    render(<InstallmentsSection installments={{ ...installments, byMonth, plans: [long, later] }} today={january} />);
    expect(bar('long')).toMatchObject({ width: '100%' });
    expect(bar('later')).toMatchObject({ marginLeft: '25%', width: '25%' });
    expect(screen.getByText('Parcela 7 de 10. Acaba em junho de 2029.')).toBeInTheDocument();
  });
  it('is not there without installments', () => {
    const { container } = render(<InstallmentsSection installments={{ plans: [], byMonth: [], drops: [], ranges: [], relief: null, remainingAmount: reais(0) }} today={january} />);
    expect(container).toBeEmptyDOMElement();
  });
});
