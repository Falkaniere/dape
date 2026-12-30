// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OutlookWideTable } from '@/components/outlook/outlook-wide-table';
import { outlookView as view } from '../../fixtures/outlook-view';

const cells = (name: string) => screen.getByRole('row', { name: new RegExp(`^${name}`) }).querySelectorAll('td');

describe('OutlookWideTable', () => {
  it('has the months as columns, with what comes in, goes out and is left', () => {
    render(<OutlookWideTable steps={view.steps} marks={view.marks} index={3} onSelect={() => undefined} />);
    expect(screen.getAllByRole('columnheader')).toHaveLength(13);
    expect(screen.getByRole('button', { name: 'Fevereiro, acaba' })).toHaveTextContent('Fev acaba');
    expect(screen.getByRole('button', { name: 'Abril, fundo do poço' })).toHaveAttribute('aria-pressed', 'true');
    expect(cells('Entra')[1]).toHaveTextContent('8.488');
    expect(cells('Sai')[1]).toHaveTextContent('10.303');
    expect(cells('Saldo no fim')[1]).toHaveTextContent('−1.000');
    expect(cells('Saldo no fim')[1]?.className).toMatch(/text-alert/);
    expect(cells('Saldo no fim')[0]?.className).not.toMatch(/text-alert/);
  });
  it('beside the Conversa it scrolls instead of squeezing the numbers into each other', () => {
    render(<OutlookWideTable steps={view.steps} marks={view.marks} index={0} onSelect={() => undefined} />);
    expect(screen.getByRole('table').className).toContain('min-w-[920px]');
    expect(screen.getByRole('table').parentElement?.className).toContain('overflow-x-auto');
  });
  it('a month of another year says which', () => {
    const steps = view.steps.map((s, i) => (i === 11 ? { ...s, referenceMonth: '2028-01' as typeof s.referenceMonth } : s));
    render(<OutlookWideTable steps={steps} marks={view.marks} index={0} onSelect={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Janeiro, 2028' })).toHaveTextContent('Jan 2028');
  });
  it('choosing a month tells which', async () => {
    const onSelect = vi.fn();
    render(<OutlookWideTable steps={view.steps} marks={view.marks} index={0} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /^Agosto/ }));
    expect(onSelect).toHaveBeenCalledWith(7);
  });
});
