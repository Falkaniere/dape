// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BillsStep } from '@/components/first-run/bills-step';
import { fakeSend } from './support';

describe('BillsStep', () => {
  it('asks for the bills and keeps the debts folded', () => {
    render(<BillsStep accounts={[]} today="2027-01-05" onChange={() => undefined} send={fakeSend().send} />);
    expect(screen.getByRole('form', { name: 'Nova conta a pagar' })).toBeInTheDocument();
    expect(screen.getByRole('group')).not.toHaveAttribute('open');
    expect(screen.getByText('Tenho empréstimo, carnê ou outra dívida')).toBeInTheDocument();
    expect(screen.getByLabelText('Que tipo de dívida é')).toBeInTheDocument();
  });
  it('opened for a debt, shows its form, and saving reloads', async () => {
    const { send, calls } = fakeSend();
    const onChange = vi.fn();
    render(<BillsStep accounts={[]} today="2027-01-05" debtsOpen onChange={onChange} send={send} />);
    expect(screen.getByRole('group')).toHaveAttribute('open');
    await userEvent.selectOptions(screen.getByLabelText('Que tipo de dívida é'), 'revolving');
    await userEvent.type(screen.getByLabelText('Com quem é a dívida'), 'Banco X');
    await userEvent.type(screen.getByLabelText('Quanto você deve hoje'), '3.000');
    await userEvent.type(screen.getByLabelText('Juros por mês (%)'), '14,5');
    await userEvent.type(screen.getByLabelText('Quanto você consegue pagar por mês'), '800');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dívida' }));
    expect(calls()[0]?.url).toBe('/api/registry/debts');
    expect(onChange).toHaveBeenCalledOnce();
  });
});
