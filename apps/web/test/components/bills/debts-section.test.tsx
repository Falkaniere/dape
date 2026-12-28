// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { civilDate, referenceMonth } from '@dape/core';
import type { Ppm } from '@dape/core';
import { DebtsSection } from '@/components/bills/debts-section';
import { reais } from '../../fixtures/bills-view';

const january = referenceMonth('2027-01');

it('lists each debt with its cost, and is not there without one', () => {
  const debt = { id: 'd', name: 'Cheque especial', balance: reais(1000), balanceDate: civilDate('2027-01-02'), rate: 80_000 as Ppm, monthInterest: reais(80), plannedPayment: reais(300), endsAt: null, neverEnds: false };
  const { container, rerender } = render(<DebtsSection debts={[debt]} today={january} />);
  expect(screen.getByRole('listitem')).toHaveTextContent('Cheque especial R$ 1.000');
  expect(screen.getByText('Juros de 8% ao mês: cerca de R$ 80 por mês.')).toBeInTheDocument();
  rerender(<DebtsSection debts={[]} today={january} />);
  expect(container).toBeEmptyDOMElement();
});
