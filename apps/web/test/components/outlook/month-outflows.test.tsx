// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MonthOutflows } from '@/components/outlook/month-outflows';
import { outlookView as view, reais } from '../../fixtures/outlook-view';

describe('MonthOutflows', () => {
  it('says what makes up the month, and what of it is an estimate', () => {
    render(<MonthOutflows step={view.steps[3]!} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Abril: saem R$ 8.620');
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Contas fixas fato 5.100', 'Parcelas fato 1.128', 'Outros gastos do cartão, no ritmo atual estimativa 2.392']);
  });
  it('inside the table, lists the lines without repeating the total of the row', () => {
    render(<MonthOutflows step={view.steps[3]!} inline />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
  it('a month without outflows says so', () => {
    const none = Object.fromEntries(Object.keys(view.steps[0]!.parts).map((k) => [k, reais(0)])) as never;
    render(<MonthOutflows step={{ ...view.steps[3]!, outflows: reais(0), parts: none }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Abril: nada sai');
  });
});
