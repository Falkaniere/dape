// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { referenceMonth } from '@dape/core';
import { InstallmentsSection } from '@/components/bills/installments-section';
import { billsView, reais } from '../../fixtures/bills-view';

const january = referenceMonth('2027-01');
const { installments } = billsView;
const blocks = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-blocks="${id}"] > span`)];

describe('InstallmentsSection', () => {
  it('leads with the relief and shows each plan and each stretch of months', () => {
    render(<InstallmentsSection installments={installments} today={january} />);
    expect(screen.getByRole('heading', { name: 'A partir de junho, você paga R$ 848 a menos por mês' })).toBeInTheDocument();
    const [fridge] = screen.getAllByRole('listitem');
    expect(fridge).toHaveTextContent('Geladeira R$ 412 por mês');
    expect(fridge).toHaveTextContent('6 de 10 já cobradas');
    expect(fridge).toHaveTextContent('Faltam 4, acaba em maio');
    expect(screen.getAllByRole('row').map((r) => r.textContent)).toEqual(['MesesParcelas por mês', 'Fevereiro a maioR$ 1.128', 'Junho a agostoR$ 280', 'A partir de setembronenhuma']);
  });
  it('draws one block per installment, filled for the ones already charged', () => {
    render(<InstallmentsSection installments={installments} today={january} />);
    expect(blocks('Geladeira')).toHaveLength(10);
    expect(blocks('Geladeira').filter((b) => b.dataset['charged'] === 'true')).toHaveLength(6);
    expect(blocks('Curso').filter((b) => b.dataset['charged'] === 'false')).toHaveLength(7);
  });
  it('is not there without installments', () => {
    const { container } = render(<InstallmentsSection installments={{ plans: [], byMonth: [], drops: [], ranges: [], relief: null, remainingAmount: reais(0) }} today={january} />);
    expect(container).toBeEmptyDOMElement();
  });
});
