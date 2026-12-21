// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import { loadGolden } from './golden';
import { ChartSteps } from '@/components/map/chart-steps';

const g1 = loadGolden('01-loan-slip.json');

describe('ChartSteps', () => {
  const p = project(g1.snapshot, g1.today, { spendingDaily: cents(5000), strategySurplus: 'avalanche' });
  if (p.type !== 'complete') throw new Error('golden incompleto');
  it('has one step per month (2 or more) and labels zero as "o chão"', () => {
    const { container } = render(<ChartSteps steps={p.steps} />);
    expect(container.querySelectorAll('[data-step]').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('o chão')).toBeInTheDocument();
  });
  it('negative steps go below the floor and positive ones above', () => {
    const { container } = render(<ChartSteps steps={p.steps} />);
    const jan = container.querySelector('[data-step="2027-01"]') as SVGRectElement;
    const feb = container.querySelector('[data-step="2027-02"]') as SVGRectElement;
    const floor = Number(container.querySelector('line')?.getAttribute('y1'));
    expect(Number(jan.getAttribute('y'))).toBeCloseTo(floor, 5); // negative position: the rectangle goes down from the floor
    expect(Number(feb.getAttribute('y')) + Number(feb.getAttribute('height'))).toBeCloseTo(floor, 5); // positive: goes up to the floor
  });
  it('shows at most 12 months, with each one\'s short name', () => {
    const { container } = render(<ChartSteps steps={p.steps} />);
    expect(container.querySelectorAll('[data-step]').length).toBeLessThanOrEqual(12);
    expect(screen.getByText('Jan')).toBeInTheDocument();
    expect(screen.getByText('Fev')).toBeInTheDocument();
  });
  it('draws the terrain (the hole and the staircase) and marks the current month with the yellow dot', () => {
    const { container } = render(<ChartSteps steps={p.steps} />);
    expect(container.querySelector('[data-terrain]')?.getAttribute('d')).toMatch(/^M0 /);
    expect(container.querySelector('circle')).toHaveAttribute('fill', '#FFC02E');
  });
  it('with an exit month, plants the flag on it with the month name', () => {
    render(<ChartSteps steps={p.steps} exitMonth={p.exitMonth} />);
    expect(p.exitMonth).toBe('2027-02');
    expect(screen.getByText('Fevereiro')).toBeInTheDocument();
  });
  it('without an exit month, there is no flag', () => {
    const { container } = render(<ChartSteps steps={p.steps} exitMonth={null} />);
    expect(container.querySelector('[data-flag]')).toBeNull();
  });
  it('without steps it does not render', () => {
    const { container } = render(<ChartSteps steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
