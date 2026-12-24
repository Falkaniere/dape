// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import { loadGolden } from './golden';
import { StepsChart } from '@/components/map/steps-chart';

const g1 = loadGolden('01-loan-bank-slip.json');

describe('StepsChart', () => {
  const p = project(g1.snapshot, g1.today, { dailySpending: cents(5000), surplusStrategy: 'avalanche' });
  if (p.type !== 'complete') throw new Error('golden incomplete');
  it('has one step per month (2 or more) and labels zero as "o chão"', () => {
    const { container } = render(<StepsChart steps={p.steps} />);
    expect(container.querySelectorAll('[data-step]').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('o chão')).toBeInTheDocument();
  });
  it('negative steps sit below the floor and positive ones above', () => {
    const { container } = render(<StepsChart steps={p.steps} />);
    const jan = container.querySelector('[data-step="2027-01"]') as SVGRectElement;
    const fev = container.querySelector('[data-step="2027-02"]') as SVGRectElement;
    const floor = Number(container.querySelector('line')?.getAttribute('y1'));
    expect(Number(jan.getAttribute('y'))).toBeCloseTo(floor, 5); // negative position: the rectangle goes down from the floor
    expect(Number(fev.getAttribute('y')) + Number(fev.getAttribute('height'))).toBeCloseTo(floor, 5); // positive: goes up to the floor
  });
  it('shows at most 12 months, with each one\'s short name', () => {
    const { container } = render(<StepsChart steps={p.steps} />);
    expect(container.querySelectorAll('[data-step]').length).toBeLessThanOrEqual(12);
    expect(screen.getByText('Jan')).toBeInTheDocument();
    expect(screen.getByText('Fev')).toBeInTheDocument();
  });
  it('draws the terrain (the hole and the stairs) and marks the current month with the yellow dot', () => {
    const { container } = render(<StepsChart steps={p.steps} />);
    expect(container.querySelector('[data-terreno]')?.getAttribute('d')).toMatch(/^M0 /);
    expect(container.querySelector('circle')).toHaveAttribute('fill', '#FFC02E');
  });
  it('with an exit month, plants the flag on it with the month name', () => {
    render(<StepsChart steps={p.steps} exitMonth={p.exitMonth} />);
    expect(p.exitMonth).toBe('2027-02');
    expect(screen.getByText('Fevereiro')).toBeInTheDocument();
  });
  it('without an exit month, there is no flag', () => {
    const { container } = render(<StepsChart steps={p.steps} exitMonth={null} />);
    expect(container.querySelector('[data-bandeira]')).toBeNull();
  });
  it('writes this month\'s position inside the hole when there is room', () => {
    const steps = [-430000, -410000, -300000, -190000, -80000, 30000, 140000, 250000].map((v, i) => ({ ...p.steps[i]!, monthEndPosition: cents(v) }));
    render(<StepsChart steps={steps} />);
    expect(screen.getByText('Este mês')).toBeInTheDocument();
    expect(screen.getByText('−R$ 4.300,00')).toBeInTheDocument();
  });
  it('leaves the position out when the label would cover the stairs', () => {
    const steps = [-10000, 300000, 600000].map((v, i) => ({ ...p.steps[i]!, monthEndPosition: cents(v) }));
    render(<StepsChart steps={steps} />);
    expect(screen.queryByText('Este mês')).toBeNull();
  });
  it('without steps it renders nothing', () => {
    const { container } = render(<StepsChart steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
