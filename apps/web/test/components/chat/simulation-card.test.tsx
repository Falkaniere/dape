// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SimulationCard } from '@/components/chat/simulation-card';

describe('SimulationCard', () => {
  it('compares the exit month without and with the purchase, and the first month that falls short', () => {
    render(<SimulationCard simulation={{ exitBefore: '2027-05' as never, exitAfter: '2027-07' as never, shortfall: { referenceMonth: '2027-01' as never, amount: 46000 as never, amountBefore: 0 as never } }} />);
    const row = (name: string) => screen.getByText(name).nextElementSibling;
    expect(row('Sem a compra')).toHaveTextContent('maio de 2027');
    expect(row('Com a compra')).toHaveTextContent('julho de 2027');
    expect(row('Falta em janeiro de 2027')).toHaveTextContent(/^R\$\s460,00$/);
  });
  it('a month that was already short also says how much was missing without the purchase', () => {
    render(<SimulationCard simulation={{ exitBefore: null, exitAfter: null, shortfall: { referenceMonth: '2027-01' as never, amount: 46000 as never, amountBefore: 28000 as never } }} />);
    expect(screen.getByText('Falta em janeiro de 2027').nextElementSibling).toHaveTextContent(/R\$\s460,00 em vez de R\$\s280,00/);
  });
  it('without an exit month or a shortfall', () => {
    render(<SimulationCard simulation={{ exitBefore: '2027-05' as never, exitAfter: null, shortfall: null }} />);
    expect(screen.getByText('sem mês de saída')).toBeInTheDocument();
    expect(screen.queryByText(/^Falta em/)).toBeNull();
  });
});
