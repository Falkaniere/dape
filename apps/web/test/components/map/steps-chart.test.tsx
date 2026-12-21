// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import { loadGolden } from './golden';
import { StepsChart } from '@/components/map/steps-chart';

const g1 = loadGolden('01-loan-bank-slip.json');

describe('GraficoDegraus', () => {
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
  it('without steps it renders nothing', () => {
    const { container } = render(<StepsChart steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
