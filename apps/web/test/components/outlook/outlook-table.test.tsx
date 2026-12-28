// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addMonths, cents, referenceMonth } from '@dape/core';
import { OutlookTable } from '@/components/outlook/outlook-table';
import { outlookView as view } from '../../fixtures/outlook-view';

const cells = (name: RegExp) => within(screen.getByRole('row', { name })).getAllByRole('cell').map((x) => x.textContent);

describe('OutlookTable', () => {
  it("has the brief's 12 months, with the marks in words", () => {
    render(<OutlookTable steps={view.steps} marks={view.marks} index={3} onSelect={vi.fn()} />);
    expect(screen.getAllByRole('row')).toHaveLength(13);
    expect(cells(/^Janeiro/)).toEqual(['8.488', '10.637', '815']);
    expect(cells(/^Fevereiro acaba/)).toEqual(['8.488', '10.303', '−1.000']);
    expect(cells(/^Abril fundo do poço/)).toEqual(['8.488', '8.620', '−1.318']);
    expect(cells(/^Julho volta ao azul/)).toEqual(['8.488', '7.460', '918']);
    expect(cells(/^Dezembro/)).toEqual(['8.488', '9.300', '5.058']);
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('Abril');
  });
  it('tapping anywhere on the row chooses the month, once', async () => {
    const onSelect = vi.fn();
    render(<OutlookTable steps={view.steps} marks={view.marks} index={3} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /^Maio/ }));
    await userEvent.click(screen.getByText('9.300'));
    expect(onSelect.mock.calls).toEqual([[4], [11]]);
  });
  it('another year is told, and long amounts get smaller to fit', () => {
    const steps = view.steps.map((s, i) => ({ ...s, referenceMonth: addMonths(referenceMonth('2027-12'), i), endBalance: cents(-1_063_745) }));
    render(<OutlookTable steps={steps} marks={{ runsOut: null, lowest: null, recovers: null }} index={0} onSelect={vi.fn()} />);
    expect(screen.getByRole('row', { name: /^Janeiro 2028/ })).toBeInTheDocument();
    expect(screen.getAllByText('−10.637,45')[0]?.className).toMatch(/text-\[13px\]/);
  });
});
